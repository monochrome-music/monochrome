import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import cookieSession from 'cookie-session';
import { createAuthGateMiddleware } from '../vite-plugin-auth-gate.js';
import { verifyAuthToken } from '../vite-plugin-auth-gate.js';
import { buildContentSecurityPolicy } from '../vite-plugin-security-headers.js';
import { createUploadMiddleware } from '../vite-plugin-upload.js';

const PNG = Buffer.from('89504e470d0a1a0a0000', 'hex');

function startServer(middleware) {
    const server = http.createServer(middleware);
    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            resolve({
                server,
                baseUrl: `http://127.0.0.1:${addr.port}`,
                close: () => new Promise((done) => server.close(done)),
            });
        });
    });
}

await describe('vite-plugin-auth-gate security controls', async () => {
    const env = {
        AUTH_ENABLED: 'true',
        AUTH_SECRET: 'test-session-secret-key-at-least-32-chars',
        POCKETBASE_URL: 'https://pb.example.test',
    };

    function createAuthServer(fetchMock) {
        const sessionMiddleware = cookieSession({
            name: 'mono_session',
            keys: [env.AUTH_SECRET],
            httpOnly: true,
            sameSite: 'lax',
        });
        const gateMiddleware = createAuthGateMiddleware({ env, fetchFn: fetchMock });

        return startServer((req, res) => {
            sessionMiddleware(req, res, () => {
                void gateMiddleware(req, res, () => {
                    res.statusCode = 200;
                    res.end('ok');
                });
            });
        });
    }

    await it('rejects unverified userId login attempts without a token', async () => {
        const srv = await createAuthServer(async () => {
            throw new Error('upstream fetch should not be called');
        });
        try {
            const res = await fetch(`${srv.baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: 'victim-uid', email: 'victim@example.test' }),
            });
            assert.equal(res.status, 401);
            assert.equal(res.headers.get('set-cookie'), null);
        } finally {
            await srv.close();
        }
    });

    await it('rejects cross-origin POST requests on auth endpoints', async () => {
        const srv = await createAuthServer(async () => {
            throw new Error('upstream fetch should not be called');
        });
        try {
            const res = await fetch(`${srv.baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Origin: 'https://evil.example',
                },
                body: JSON.stringify({ userId: 'u1', token: 'tok' }),
            });
            assert.equal(res.status, 403);
        } finally {
            await srv.close();
        }
    });

    await it('rejects oversized JSON request bodies with 413', async () => {
        const srv = await createAuthServer(async () => {
            throw new Error('upstream fetch should not be called');
        });
        try {
            const oversizedPayload = JSON.stringify({ token: 'x'.repeat(70 * 1024), userId: 'u1' });
            const res = await fetch(`${srv.baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: oversizedPayload,
            });
            assert.equal(res.status, 413);
        } finally {
            await srv.close();
        }
    });

    await it('verifies token subject against upstream PocketBase before minting session cookie', async () => {
        const srv = await createAuthServer(async () => {
            return new Response(JSON.stringify({ record: { id: 'real-uid', email: 'user@example.test' } }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            });
        });
        try {
            const mismatched = await fetch(`${srv.baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: 'spoofed-uid', token: 'valid-token' }),
            });
            assert.equal(mismatched.status, 401);

            const valid = await fetch(`${srv.baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId: 'real-uid', token: 'valid-token' }),
            });
            assert.equal(valid.status, 200);
            assert.ok(valid.headers.get('set-cookie')?.includes('mono_session='));
        } finally {
            await srv.close();
        }
    });

    await it('refuses a correctly signed session once it is older than the configured lifetime', async (t) => {
        const srv = await createAuthServer(async () => Response.json({ record: { id: 'uid' } }));
        try {
            const login = await fetch(`${srv.baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: 'valid-token' }),
            });
            const cookie = login.headers
                .getSetCookie()
                .map((value) => value.split(';')[0])
                .join('; ');
            const open = () => fetch(`${srv.baseUrl}/library`, { headers: { cookie }, redirect: 'manual' });
            assert.equal((await open()).status, 200);

            t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 7 * 24 * 60 * 60 * 1000 });
            const expired = await open();
            assert.equal(expired.status, 302);
            assert.equal(expired.headers.get('location'), '/login');
        } finally {
            await srv.close();
        }
    });

    await it('asks Appwrite under the version path of its endpoint', async () => {
        let requested;
        const result = await verifyAuthToken(
            { token: 'jwt' },
            { APPWRITE_ENDPOINT: 'https://appwrite.example/v1', APPWRITE_PROJECT_ID: 'p' },
            async (url) => {
                requested = url;
                return Response.json({ $id: 'uid' });
            }
        );
        assert.equal(requested, 'https://appwrite.example/v1/account');
        assert.equal(result.uid, 'uid');
    });
});

await describe('vite-plugin-upload security controls', async () => {
    await it('rejects missing API key and unauthenticated upload requests', async () => {
        const middleware = createUploadMiddleware(
            () => ({ AUTH_ENABLED: 'false', MEDIA_UPLOAD_API_KEY: 'expected-secret-key' }),
            async () => new Response('https://catbox.moe/ok.png', { status: 200 })
        );
        const srv = await startServer((req, res) => {
            void middleware(req, res, () => {
                res.statusCode = 404;
                res.end();
            });
        });
        try {
            const form = new FormData();
            form.append('file', new Blob(['pngdata'], { type: 'image/png' }), 'cover.png');
            const res = await fetch(`${srv.baseUrl}/upload`, { method: 'POST', body: form });
            assert.equal(res.status, 401);
        } finally {
            await srv.close();
        }
    });

    await it('rejects non-raster MIME types like SVG and HTML with 415', async () => {
        const middleware = createUploadMiddleware(
            () => ({ AUTH_ENABLED: 'false', MEDIA_UPLOAD_API_KEY: 'expected-secret-key' }),
            async () => new Response('https://catbox.moe/bad.svg', { status: 200 })
        );
        const srv = await startServer((req, res) => {
            void middleware(req, res, () => {
                res.statusCode = 404;
                res.end();
            });
        });
        try {
            const form = new FormData();
            form.append('file', new Blob(['<svg onload=alert(1)/>'], { type: 'image/svg+xml' }), 'evil.svg');
            const res = await fetch(`${srv.baseUrl}/upload`, {
                method: 'POST',
                headers: { 'x-api-key': 'expected-secret-key' },
                body: form,
            });
            assert.equal(res.status, 415);
        } finally {
            await srv.close();
        }
    });

    await it('judges an upload by its bytes and names it by the detected type', async () => {
        let relayed = null;
        const middleware = createUploadMiddleware(
            () => ({}),
            async (_url, { body }) => {
                relayed = body.get('fileToUpload');
                return new Response('https://files.catbox.moe/a.png');
            }
        );
        const srv = await startServer((req, res) => void middleware(req, res, () => res.end()));
        const upload = (content) => {
            const form = new FormData();
            form.append('file', new Blob([content], { type: 'image/jpeg' }), 'page.html');
            return fetch(`${srv.baseUrl}/upload`, { method: 'POST', body: form });
        };
        try {
            assert.equal((await upload('<script>alert(1)</script>')).status, 415);
            assert.equal(relayed, null);

            assert.equal((await upload(PNG)).status, 200);
            assert.equal(relayed.name, 'page.png');
            assert.equal(relayed.type, 'image/png');
        } finally {
            await srv.close();
        }
    });

    await it('does not leak internal errors on upstream failure and accepts valid PNGs', async () => {
        let shouldFail = true;
        const middleware = createUploadMiddleware(
            () => ({ AUTH_ENABLED: 'false', MEDIA_UPLOAD_API_KEY: 'expected-secret-key' }),
            async () => {
                if (shouldFail) {
                    throw new Error('ECONNREFUSED 10.0.0.5:443 internal debug message');
                }
                return new Response('https://catbox.moe/abc123.png', { status: 200 });
            }
        );
        const srv = await startServer((req, res) => {
            void middleware(req, res, () => {
                res.statusCode = 404;
                res.end();
            });
        });
        try {
            const form = new FormData();
            form.append('file', new Blob([PNG], { type: 'image/png' }), 'art.png');

            const failedRes = await fetch(`${srv.baseUrl}/upload`, {
                method: 'POST',
                headers: { 'x-api-key': 'expected-secret-key' },
                body: form,
            });
            assert.equal(failedRes.status, 500);
            const failedBody = await failedRes.json();
            assert.equal(failedBody.error, 'Upload failed');

            shouldFail = false;
            const okForm = new FormData();
            okForm.append('file', new Blob([PNG], { type: 'image/png' }), 'art.png');
            const okRes = await fetch(`${srv.baseUrl}/upload`, {
                method: 'POST',
                headers: { 'x-api-key': 'expected-secret-key' },
                body: okForm,
            });
            assert.equal(okRes.status, 200);
            const okBody = await okRes.json();
            assert.deepEqual(okBody, { success: true, url: 'https://catbox.moe/abc123.png' });
        } finally {
            await srv.close();
        }
    });
});

await describe('content security policy', async () => {
    await it('allows inline scripts by hash only, and plain HTTP only for the configured account server', () => {
        const policy = buildContentSecurityPolicy(
            ['<script>let a = 1;</script><script src="/x.js"></script>'],
            ['http://localhost:8090/api']
        );
        const directive = (name) => policy.split('; ').find((part) => part.startsWith(`${name} `));
        assert.match(directive('script-src'), /'sha256-[A-Za-z0-9+/]{43}='/);
        assert.doesNotMatch(directive('script-src'), /'unsafe-inline'|https:(?:\s|$)/);
        assert.equal(policy.match(/'sha256-/g).length, 1);
        assert.match(directive('connect-src'), / http:\/\/localhost:8090$/);
    });
});
