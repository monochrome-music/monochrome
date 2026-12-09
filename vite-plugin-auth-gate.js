import { timingSafeEqual, createHash } from 'crypto';
import { readFileSync, existsSync } from 'fs';
import { extname, join } from 'path';
import cookieSession from 'cookie-session';
import { loadEnv } from 'vite';

const MAX_JSON_BODY_BYTES = 64 * 1024;

export class PayloadTooLargeError extends Error {
    constructor() {
        super('Request body exceeds limit');
        this.statusCode = 413;
    }
}

export function parseJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let totalBytes = 0;
        let settled = false;

        req.on('data', (chunk) => {
            if (settled) return;
            totalBytes += chunk.length;
            if (totalBytes > maxBytes) {
                settled = true;
                reject(new PayloadTooLargeError());
                return;
            }
            chunks.push(chunk);
        });

        req.on('end', () => {
            if (settled) return;
            settled = true;
            try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(JSON.parse(raw || '{}'));
            } catch {
                reject(new Error('Invalid JSON'));
            }
        });

        req.on('error', (err) => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        });
    });
}

export function safeTokenEquals(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
    const digestA = createHash('sha256').update(a).digest();
    const digestB = createHash('sha256').update(b).digest();
    return timingSafeEqual(digestA, digestB);
}

export function isSameOriginRequest(req) {
    const host = req.headers?.host;
    if (!host) return true;
    const originHeader = req.headers?.origin || req.headers?.referer;
    if (!originHeader) return true;
    try {
        const parsed = new URL(originHeader);
        return parsed.host === host;
    } catch {
        return false;
    }
}

export async function verifyAuthToken(body, env, fetchFn = globalThis.fetch) {
    if (!body || typeof body !== 'object') {
        return { ok: false, status: 400, error: 'Missing request payload' };
    }

    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const requestedUserId = typeof body.userId === 'string' ? body.userId.trim() : '';

    if (env.AUTH_GATE_TOKEN) {
        if (!token || !safeTokenEquals(token, env.AUTH_GATE_TOKEN)) {
            return { ok: false, status: 401, error: 'Invalid credentials' };
        }
        if (!requestedUserId) {
            return { ok: false, status: 400, error: 'Missing userId' };
        }
        return {
            ok: true,
            uid: requestedUserId,
            email: typeof body.email === 'string' ? body.email : undefined,
        };
    }

    if (!token) {
        return { ok: false, status: 401, error: 'Verification token required' };
    }

    if (env.POCKETBASE_URL) {
        const verifyUrl = new URL('/api/collections/users/auth-refresh', env.POCKETBASE_URL).href;
        const response = await fetchFn(verifyUrl, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok) {
            return { ok: false, status: 401, error: 'Invalid session token' };
        }
        const data = await response.json();
        const record = data?.record;
        if (!record?.id || (requestedUserId && record.id !== requestedUserId)) {
            return { ok: false, status: 401, error: 'Token subject mismatch' };
        }
        return {
            ok: true,
            uid: String(record.id),
            email: typeof record.email === 'string' ? record.email : undefined,
        };
    }

    if (env.APPWRITE_ENDPOINT && env.APPWRITE_PROJECT_ID) {
        const verifyUrl = new URL('/account', env.APPWRITE_ENDPOINT).href;
        const response = await fetchFn(verifyUrl, {
            method: 'GET',
            headers: {
                'X-Appwrite-Project': env.APPWRITE_PROJECT_ID,
                'X-Appwrite-JWT': token,
            },
        });
        if (!response.ok) {
            return { ok: false, status: 401, error: 'Invalid Appwrite session' };
        }
        const account = await response.json();
        if (!account?.$id || (requestedUserId && account.$id !== requestedUserId)) {
            return { ok: false, status: 401, error: 'Account mismatch' };
        }
        return {
            ok: true,
            uid: String(account.$id),
            email: typeof account.email === 'string' ? account.email : undefined,
        };
    }

    const authBaseUrl = env.AUTH_URL || env.BETTER_AUTH_URL;
    if (authBaseUrl) {
        const verifyUrl = new URL('/api/auth/get-session', authBaseUrl).href;
        const response = await fetchFn(verifyUrl, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${token}`,
            },
        });
        if (!response.ok) {
            return { ok: false, status: 401, error: 'Invalid auth session' };
        }
        const sessionData = await response.json();
        const uid = sessionData?.user?.id || sessionData?.session?.userId;
        if (!uid || (requestedUserId && String(uid) !== requestedUserId)) {
            return { ok: false, status: 401, error: 'Session subject mismatch' };
        }
        return {
            ok: true,
            uid: String(uid),
            email: typeof sessionData?.user?.email === 'string' ? sessionData.user.email : undefined,
        };
    }

    return { ok: false, status: 401, error: 'Auth verification provider not configured' };
}

function sendJson(res, statusCode, payload) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
}

export function createAuthGateMiddleware({ env, indexHtml = null, loginHtml = null, fetchFn = globalThis.fetch }) {
    return async (req, res, next) => {
        const url = req.url.split('?')[0];

        if (url === '/login' || url === '/login.html') {
            if (req.session && req.session.uid) {
                res.writeHead(302, { Location: '/' });
                res.end();
                return;
            }
            if (loginHtml) {
                res.setHeader('Content-Type', 'text/html');
                res.setHeader('Cache-Control', 'no-store');
                res.end(loginHtml);
            } else {
                res.statusCode = 404;
                res.end('Login page not found');
            }
            return;
        }

        if (url === '/api/auth/login' && req.method === 'POST') {
            if (!isSameOriginRequest(req)) {
                sendJson(res, 403, { error: 'Forbidden origin' });
                return;
            }
            try {
                const body = await parseJsonBody(req);
                const result = await verifyAuthToken(body, env, fetchFn);
                if (!result.ok) {
                    sendJson(res, result.status, { error: result.error });
                    return;
                }
                req.session.uid = result.uid;
                req.session.email = result.email;
                req.session.iat = Date.now();
                sendJson(res, 200, { ok: true });
            } catch (err) {
                if (err instanceof PayloadTooLargeError || err?.statusCode === 413) {
                    res.setHeader('Connection', 'close');
                    sendJson(res, 413, { error: 'Payload too large' });
                    return;
                }
                console.error('Login session creation failed');
                sendJson(res, 401, { error: 'Login failed' });
            }
            return;
        }

        if (url === '/api/auth/logout' && req.method === 'POST') {
            if (!isSameOriginRequest(req)) {
                sendJson(res, 403, { error: 'Forbidden origin' });
                return;
            }
            req.session = null;
            res.setHeader('Clear-Site-Data', '"cache", "storage"');
            sendJson(res, 200, { ok: true });
            return;
        }

        if (!req.session || !req.session.uid) {
            const ext = extname(url);
            if (ext && ext !== '.html') {
                res.statusCode = 401;
                res.end('Unauthorized');
            } else {
                res.writeHead(302, { Location: '/login' });
                res.end();
            }
            return;
        }

        const ext = extname(url);
        if ((!ext || ext === '.html') && indexHtml) {
            res.setHeader('Content-Type', 'text/html');
            res.setHeader('Cache-Control', 'no-store');
            res.end(indexHtml);
            return;
        }

        next();
    };
}

function buildInjectionScript(env) {
    const AUTH_ENABLED = (env.AUTH_ENABLED ?? 'false') !== 'false';
    const APPWRITE_ENDPOINT = env.APPWRITE_ENDPOINT;
    const APPWRITE_PROJECT_ID = env.APPWRITE_PROJECT_ID;
    const AUTH_URL = env.AUTH_URL || env.BETTER_AUTH_URL;
    const POCKETBASE_URL = env.POCKETBASE_URL;
    const AUTH_GOOGLE_ENABLED = env.AUTH_GOOGLE_ENABLED;
    const AUTH_EMAIL_ENABLED = env.AUTH_EMAIL_ENABLED;

    const flags = [];
    if (AUTH_ENABLED) flags.push('window.__AUTH_GATE__=true');
    const authProviderOverrides = {};
    if (AUTH_GOOGLE_ENABLED !== undefined) {
        authProviderOverrides.google = AUTH_GOOGLE_ENABLED !== 'false';
    }
    if (AUTH_EMAIL_ENABLED !== undefined) {
        authProviderOverrides.password = AUTH_EMAIL_ENABLED !== 'false';
    }
    if (Object.keys(authProviderOverrides).length > 0) {
        flags.push(`window.__AUTH_PROVIDERS__=${JSON.stringify(authProviderOverrides)}`);
    }
    if (AUTH_URL) flags.push(`window.__AUTH_URL__=${JSON.stringify(AUTH_URL)}`);
    if (APPWRITE_ENDPOINT) flags.push(`window.__APPWRITE_ENDPOINT__=${JSON.stringify(APPWRITE_ENDPOINT)}`);
    if (APPWRITE_PROJECT_ID) flags.push(`window.__APPWRITE_PROJECT_ID__=${JSON.stringify(APPWRITE_PROJECT_ID)}`);
    if (POCKETBASE_URL) flags.push(`window.__POCKETBASE_URL__=${JSON.stringify(POCKETBASE_URL)}`);

    return flags.length > 0 ? `<script>${flags.join(';')}</script>` : null;
}

export default function authGatePlugin() {
    let env = {};

    return {
        name: 'auth-gate',

        config(_, { mode }) {
            env = loadEnv(mode, process.cwd(), '');
        },

        transformIndexHtml(html) {
            const scriptTag = buildInjectionScript(env);
            return scriptTag ? html.replace('</head>', `${scriptTag}\n</head>`) : html;
        },

        configurePreviewServer(server) {
            const configScript = buildInjectionScript(env);
            const distDir = join(process.cwd(), 'dist');

            let indexHtml = null;
            const indexPath = join(distDir, 'index.html');
            if (configScript && existsSync(indexPath)) {
                indexHtml = readFileSync(indexPath, 'utf-8');
                indexHtml = indexHtml.replace('</head>', `${configScript}\n</head>`);
            }

            let loginHtml = null;
            const AUTH_ENABLED = (env.AUTH_ENABLED ?? 'false') !== 'false';
            if (AUTH_ENABLED) {
                const loginPath = join(distDir, 'login.html');
                if (existsSync(loginPath)) {
                    loginHtml = readFileSync(loginPath, 'utf-8');
                    if (configScript) loginHtml = loginHtml.replace('</head>', `${configScript}\n</head>`);
                }
            }

            server.middlewares.use((req, res, next) => {
                if (req.url.split('?')[0] === '/health') {
                    res.end('OK');
                    return;
                }
                next();
            });

            if (AUTH_ENABLED) {
                const AUTH_SECRET = env.AUTH_SECRET;
                const SESSION_MAX_AGE = Number(env.SESSION_MAX_AGE) || 7 * 24 * 60 * 60 * 1000;

                if (!AUTH_SECRET) {
                    console.error('AUTH_SECRET is required when AUTH_ENABLED=true');
                    process.exit(1);
                }

                console.log('Auth gate enabled');

                server.middlewares.use(
                    cookieSession({
                        name: 'mono_session',
                        keys: [AUTH_SECRET],
                        maxAge: SESSION_MAX_AGE,
                        httpOnly: true,
                        sameSite: 'lax',
                        secure: env.COOKIE_SECURE === 'true',
                    })
                );

                server.middlewares.use(createAuthGateMiddleware({ env, indexHtml, loginHtml }));
            } else if (indexHtml) {
                server.middlewares.use((req, res, next) => {
                    const url = req.url.split('?')[0];
                    const ext = extname(url);
                    if (!ext || ext === '.html') {
                        res.setHeader('Content-Type', 'text/html');
                        res.end(indexHtml);
                        return;
                    }
                    next();
                });
            }
        },
    };
}
