// js/accounts/auth.js
import { AUTH_BASE_URL, authClient } from './config.js';

const LEGACY_AUTH_TOKEN_KEY = 'monochrome-auth-token';
const NATIVE_OAUTH_HANDLED_URLS_KEY = 'monochrome-native-oauth-handled-urls';
const NATIVE_OAUTH_SCHEME = 'monochrome';
const NATIVE_OAUTH_HOST = 'auth-callback';
let authToken = localStorage.getItem(LEGACY_AUTH_TOKEN_KEY) || '';

function normalizeUser(user) {
    if (!user) return null;
    return { ...user, $id: user.id };
}

export function getAuthToken() {
    return authToken;
}

function storeAuthToken(token) {
    authToken = token || '';
    if (authToken) localStorage.setItem(LEGACY_AUTH_TOKEN_KEY, authToken);
    else localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
}

function clearAuthToken() {
    authToken = '';
    localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
}

function isCapacitorNative() {
    return !!(window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() !== 'web');
}

function tauriInvoke() {
    return window.__TAURI_INTERNALS__?.invoke;
}

function getCapacitorPlugin(name) {
    return window.Capacitor?.Plugins?.[name];
}

async function getBrowserPlugin() {
    const plugin = getCapacitorPlugin('Browser');
    if (plugin?.open) return plugin;

    try {
        const { Browser } = await import('@capacitor/browser');
        return Browser;
    } catch {
        return plugin;
    }
}

async function getAppPlugin() {
    const plugin = getCapacitorPlugin('App');
    if (plugin?.addListener) return plugin;

    try {
        const { App } = await import('@capacitor/app');
        return App;
    } catch {
        return plugin;
    }
}

function getNativeOAuthCallbackURL() {
    return `${AUTH_BASE_URL}/api/native/oauth/callback`;
}

function getOAuthParams(urlString = window.location.href) {
    let url;
    try {
        url = new URL(urlString);
    } catch {
        return null;
    }

    const params = new URLSearchParams(url.search);
    if (!params.size && url.hash?.startsWith('#')) {
        const hashParams = new URLSearchParams(url.hash.slice(1));
        if (hashParams.size) return hashParams;
    }
    return params;
}

function hasOAuthParams(params) {
    return !!(params && (params.has('oauth') || params.has('userId') || params.has('secret') || params.has('error')));
}

function getHandledNativeOAuthUrls() {
    try {
        const urls = JSON.parse(sessionStorage.getItem(NATIVE_OAUTH_HANDLED_URLS_KEY) || '[]');
        return Array.isArray(urls) ? urls : [];
    } catch {
        return [];
    }
}

function wasNativeOAuthUrlHandled(url) {
    return getHandledNativeOAuthUrls().includes(url);
}

function markNativeOAuthUrlHandled(url) {
    if (!url) return;
    const urls = getHandledNativeOAuthUrls().filter((value) => value !== url);
    urls.unshift(url);
    sessionStorage.setItem(NATIVE_OAUTH_HANDLED_URLS_KEY, JSON.stringify(urls.slice(0, 10)));
}

function getNativeOAuthError(params) {
    if (!params?.has('error')) return null;
    const error = params.get('error') || 'unknown_error';
    const description = params.get('error_description');
    return description ? `${error}: ${description}` : error;
}

function getErrorMessage(data, fallback) {
    if (data?.error?.message) return data.error.message;
    if (typeof data?.error === 'string') return data.error;
    if (data?.message) return data.message;
    if (typeof data === 'string' && data.trim()) return data;
    return fallback;
}

function findOAuthUrl(data, response) {
    const candidates = [
        data?.url,
        data?.data?.url,
        data?.redirectURL,
        data?.redirectUrl,
        data?.data?.redirectURL,
        data?.data?.redirectUrl,
        response?.redirected ? response.url : null,
    ];

    return candidates.find((value) => typeof value === 'string' && /^https?:\/\//i.test(value));
}

function authError(error) {
    const e = new Error(error?.message || 'Request failed');
    e.code = error?.code;
    return e;
}

async function readAuthResponse(response) {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) return response.json();

    const text = await response.text();
    if (!text) return null;

    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}
function showDesktopSignIn(code, { reopen, cancel }) {
    const overlay = document.createElement('div');
    overlay.style.cssText =
        'position:fixed;inset:0;z-index:100000;display:grid;place-items:center;background:rgba(0,0,0,.6);backdrop-filter:blur(4px)';
    const card = document.createElement('div');
    card.style.cssText =
        'max-width:340px;padding:28px;border-radius:16px;background:var(--card,#111);color:var(--foreground,#fff);border:1px solid var(--border,#333);text-align:center;font-family:inherit';
    const title = document.createElement('h3');
    title.textContent = 'Continue in your browser';
    title.style.cssText = 'margin:0 0 8px;font-size:18px';
    const hint = document.createElement('p');
    hint.textContent = 'Finish signing in on the page that opened. Check that it shows this code:';
    hint.style.cssText = 'margin:0;color:var(--muted-foreground,#aaa);font-size:14px';
    const codeEl = document.createElement('div');
    codeEl.textContent = code;
    codeEl.style.cssText = 'margin:18px 0;font:600 26px ui-monospace,monospace;letter-spacing:4px';
    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;justify-content:center';
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn-secondary';
    again.textContent = 'Open again';
    again.onclick = reopen;
    const stop = document.createElement('button');
    stop.type = 'button';
    stop.className = 'btn-secondary';
    stop.textContent = 'Cancel';
    stop.onclick = cancel;
    actions.append(again, stop);
    card.append(title, hint, codeEl, actions);
    overlay.append(card);
    document.body.append(overlay);
    return overlay;
}

async function openNativeOAuthUrl(url) {
    const Browser = await getBrowserPlugin();
    if (Browser?.open) {
        await Browser.open({ url, presentationStyle: 'fullscreen' });
        return;
    }

    const opened = window.open(url, '_system');
    if (!opened) {
        window.location.href = url;
    }
}

async function closeNativeOAuthBrowser() {
    try {
        await (await getBrowserPlugin())?.close?.();
    } catch {
        // Browser.close throws on Android when no custom tab is active.
    }
}

async function getSessionFromBearerToken() {
    const token = getAuthToken();
    if (!token) return null;

    const response = await fetch(`${AUTH_BASE_URL}/api/me`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401) {
        clearAuthToken();
        return null;
    }
    if (!response.ok) throw new Error(`Session check failed: ${response.status}`);
    return response.json();
}

async function getCurrentSession() {
    if (isCapacitorNative() && getAuthToken()) {
        return getSessionFromBearerToken();
    }

    const { data: session } = await authClient.getSession();
    if (session?.user) return session;

    return getSessionFromBearerToken();
}

export class AuthManager {
    constructor() {
        this.user = null;
        this.authListeners = [];
        this.authRefreshId = 0;
        this.setupNativeOAuthListener().catch(console.error);
        this.init().catch(console.error);
    }

    async init() {
        const params = getOAuthParams();
        if (this.applyOAuthParams(params)) {
            window.history.replaceState({}, '', window.location.pathname);
        }

        await this.refreshAuthState();
    }

    applyOAuthParams(params) {
        if (!hasOAuthParams(params)) return false;

        const nativeOAuthError = getNativeOAuthError(params);
        if (nativeOAuthError) {
            console.error('Native OAuth failed:', nativeOAuthError);
            alert(`Login failed: ${nativeOAuthError}`);
            return true;
        }

        if (params.has('secret')) {
            storeAuthToken(params.get('secret'));
        }
        return true;
    }

    setUser(user) {
        this.user = normalizeUser(user);
        this.updateUI(this.user);
        this.authListeners.forEach((listener) => listener(this.user));
    }

    async refreshAuthState() {
        const refreshId = ++this.authRefreshId;
        const applyUser = (user) => {
            if (refreshId !== this.authRefreshId) return false;
            this.setUser(user);
            return true;
        };

        try {
            const session = await getCurrentSession();
            applyUser(session?.user);
        } catch (error) {
            if (refreshId !== this.authRefreshId) return;
            console.warn('Session check failed:', error);
            this.setUser(null);
        }
    }

    async setupNativeOAuthListener() {
        if (!isCapacitorNative()) return;

        const App = await getAppPlugin();
        if (!App?.addListener) return;

        App.addListener('appUrlOpen', async (event) => {
            await this.handleNativeOAuthCallback(event?.url);
        });

        const launchEvent = await App.getLaunchUrl?.();
        if (launchEvent?.url) this.handleNativeOAuthCallback(launchEvent.url);
    }

    async handleNativeOAuthCallback(url) {
        if (!url || wasNativeOAuthUrlHandled(url)) return false;

        const params = getOAuthParams(url);
        if (!hasOAuthParams(params)) return false;

        markNativeOAuthUrlHandled(url);
        await closeNativeOAuthBrowser();

        const shouldReload = params.has('secret') && !params.has('error');
        this.applyOAuthParams(params);
        window.history.replaceState({}, '', window.location.pathname);

        if (shouldReload) {
            window.location.reload();
            return true;
        }

        await this.refreshAuthState();
        return true;
    }

    onAuthStateChanged(callback) {
        this.authListeners.push(callback);
        if (this.user !== null) {
            callback(this.user);
        }
    }

    async _signInDesktop(provider, invoke) {
        this._desktopSignIn?.cancel();
        const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
        const handoff = Array.from(crypto.getRandomValues(new Uint8Array(40)), (b) => alphabet[b % 36]).join('');
        const code = `${handoff.slice(0, 3)}-${handoff.slice(3, 6)}`.toUpperCase();
        const url = `${AUTH_BASE_URL}/api/desktop/login?provider=${encodeURIComponent(provider)}&h=${handoff}`;

        let cancelled = false;
        const overlay = showDesktopSignIn(code, {
            reopen: () => invoke('open_external', { url }).catch(() => {}),
            cancel: () => session.cancel(),
        });
        const session = {
            cancel: () => {
                cancelled = true;
                overlay.remove();
                if (this._desktopSignIn === session) this._desktopSignIn = null;
            },
        };
        this._desktopSignIn = session;

        try {
            await invoke('open_external', { url });
            const deadline = Date.now() + 10 * 60 * 1000;
            while (!cancelled && Date.now() < deadline) {
                await new Promise((r) => setTimeout(r, 1500));
                if (cancelled) return;
                let res;
                try {
                    res = await fetch(`${AUTH_BASE_URL}/api/desktop/poll?h=${handoff}`, { cache: 'no-store' });
                } catch {
                    continue;
                }
                if (res.status === 202) continue;
                const data = await res.json().catch(() => null);
                if (!res.ok || !data) continue;
                session.cancel();
                const params = new URLSearchParams();
                for (const key of ['secret', 'userId', 'error', 'error_description']) {
                    if (data[key]) params.set(key, data[key]);
                }
                const ok = params.has('secret') && !params.has('error');
                this.applyOAuthParams(params);
                if (ok) window.location.reload();
                else await this.refreshAuthState();
                return;
            }
            if (!cancelled) {
                session.cancel();
                alert('Login timed out. Please try again.');
            }
        } catch (error) {
            session.cancel();
            throw error;
        }
    }

    async _signInSocial(provider) {
        try {
            const invoke = tauriInvoke();
            const isNative = isCapacitorNative() || !!invoke;
            const callbackURL = isNative ? getNativeOAuthCallbackURL() : window.location.origin + '/index.html';
            const errorCallbackURL = callbackURL;

            if (invoke) {
                await this._signInDesktop(provider, invoke);
                return;
            }

            if (isNative) {
                const res = await fetch(`${AUTH_BASE_URL}/api/auth/sign-in/social`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ provider, callbackURL, errorCallbackURL, disableRedirect: true }),
                    credentials: 'include',
                });
                const data = await readAuthResponse(res);
                const oauthUrl = findOAuthUrl(data, res);
                if (oauthUrl) {
                    await openNativeOAuthUrl(oauthUrl);
                    return;
                }
                if (!res.ok || data?.error || data?.message) {
                    throw new Error(getErrorMessage(data, `OAuth URL fetch failed (${res.status})`));
                }
                throw new Error(`Unexpected response from auth server: ${JSON.stringify(data)}`);
            }

            await authClient.signIn.social({
                provider,
                callbackURL: window.location.origin + '/index.html',
                errorCallbackURL: window.location.origin + '/index.html',
            });
        } catch (error) {
            console.error('Login failed:', error);
            alert(`Login failed: ${error.message}`);
        }
    }

    async signInWithGoogle() {
        return this._signInSocial('google');
    }
    async signInWithGitHub() {
        return this._signInSocial('github');
    }
    async signInWithDiscord() {
        return this._signInSocial('discord');
    }

    async signInWithEmail(email, password) {
        try {
            const { data, error } = await authClient.signIn.email({ email, password });
            if (error) throw authError(error);

            storeAuthToken(data?.token);
            this.user = normalizeUser(data.user);
            this.updateUI(this.user);
            this.authListeners.forEach((listener) => listener(this.user));
            return this.user;
        } catch (error) {
            if (error.code !== 'EMAIL_NOT_VERIFIED') {
                console.error('Email Login failed:', error);
                alert(`Login failed: ${error.message}`);
            }
            throw error;
        }
    }

    async verifyEmailCode(email, password, otp) {
        const response = await fetch(`${AUTH_BASE_URL}/api/auth/email-otp/verify-email`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, otp }),
        });
        const data = await readAuthResponse(response);
        if (!response.ok) throw authError({ ...data, message: getErrorMessage(data, 'Verification failed') });
        storeAuthToken(data?.token);
        this.user = normalizeUser(data.user);
        this.updateUI(this.user);
        this.authListeners.forEach((listener) => listener(this.user));
        return this.user;
    }

    async signUpWithEmail(email, password) {
        try {
            const { data, error } = await authClient.signUp.email({
                email,
                password,
                name: email.split('@')[0],
            });
            if (error) throw authError(error);

            storeAuthToken(data?.token);
            this.user = normalizeUser(data.user);
            this.updateUI(this.user);
            this.authListeners.forEach((listener) => listener(this.user));
            return this.user;
        } catch (error) {
            if (error.code !== 'EMAIL_NOT_VERIFIED') {
                console.error('Sign Up failed:', error);
                alert(`Sign Up failed: ${error.message}`);
            }
            throw error;
        }
    }

    async sendPasswordReset(email) {
        try {
            const { error } = await authClient.requestPasswordReset({
                email,
                redirectTo: window.location.origin + '/reset-password',
            });
            if (error) throw new Error(error.message);
            alert(`Password reset email sent to ${email}`);
        } catch (error) {
            console.error('Password reset failed:', error);
            alert(`Failed to send reset email: ${error.message}`);
            throw error;
        }
    }

    async resetPassword(token, password, confirmPassword) {
        if (password !== confirmPassword) {
            throw new Error('Passwords do not match');
        }
        try {
            const { error } = await authClient.resetPassword({ newPassword: password, token });
            if (error) throw new Error(error.message);
        } catch (error) {
            console.error('Password reset failed:', error);
            throw error;
        }
    }

    async signOut() {
        try {
            await authClient.signOut();
        } catch (error) {
            console.error('Remote logout failed:', error);
        } finally {
            clearAuthToken();
            this.user = null;
            this.updateUI(null);
            this.authListeners.forEach((listener) => listener(null));

            if (window.__AUTH_GATE__) {
                window.location.href = '/login';
            } else {
                window.location.reload();
            }
        }
    }

    updateUI(user) {
        const connectBtn = document.getElementById('auth-connect-btn');
        const clearDataBtn = document.getElementById('auth-clear-cloud-btn');
        const statusText = document.getElementById('auth-status');
        const emailContainer = document.getElementById('email-auth-container');
        const emailToggleBtn = document.getElementById('toggle-email-auth-btn');
        const githubBtn = document.getElementById('auth-github-btn');
        const discordBtn = document.getElementById('auth-discord-btn');

        if (!connectBtn) return;

        const setUnavailable = (btn, label, off) => {
            if (!btn) return;
            btn.disabled = off;
            btn.classList.toggle('auth-unavailable', off);
            if (off) {
                btn.textContent = `${label} (temporarily unavailable)`;
                btn.title = 'Temporarily unavailable';
                btn.onclick = null;
            } else {
                btn.removeAttribute('title');
            }
        };
        setUnavailable(connectBtn, '', false);

        if (window.__AUTH_GATE__) {
            connectBtn.textContent = 'Sign Out';
            connectBtn.classList.add('danger');
            connectBtn.onclick = () => this.signOut();
            if (clearDataBtn) clearDataBtn.style.display = 'none';
            if (emailContainer) emailContainer.style.display = 'none';
            if (emailToggleBtn) emailToggleBtn.style.display = 'none';
            if (githubBtn) githubBtn.style.display = 'none';
            if (discordBtn) discordBtn.style.display = 'none';
            if (statusText) statusText.textContent = user ? `Signed in as ${user.email}` : 'Signed in';

            const accountPage = document.getElementById('page-account');
            if (accountPage) {
                const title = accountPage.querySelector('.section-title');
                if (title) title.textContent = 'Account';
                accountPage.querySelectorAll('.account-content > p, .account-content > div').forEach((el) => {
                    if (el.id !== 'auth-status' && el.id !== 'auth-buttons-container') {
                        el.style.display = 'none';
                    }
                });
            }

            const customDbBtn = document.getElementById('custom-db-btn');
            if (customDbBtn) {
                const pbFromEnv = !!window.__POCKETBASE_URL__;
                if (pbFromEnv) {
                    const settingItem = customDbBtn.closest('.setting-item');
                    if (settingItem) settingItem.style.display = 'none';
                }
            }

            return;
        }

        if (user) {
            connectBtn.textContent = 'Sign Out';
            connectBtn.classList.add('danger');
            connectBtn.onclick = () => this.signOut();

            if (clearDataBtn) clearDataBtn.style.display = 'block';
            if (emailContainer) emailContainer.style.display = 'none';
            if (emailToggleBtn) emailToggleBtn.style.display = 'none';
            if (githubBtn) githubBtn.style.display = 'none';
            if (discordBtn) discordBtn.style.display = 'none';
            if (statusText) statusText.textContent = `Signed in as ${user.email}`;
        } else {
            connectBtn.classList.remove('danger');
            setUnavailable(connectBtn, 'Connect with Google', true);

            if (clearDataBtn) clearDataBtn.style.display = 'none';
            if (emailToggleBtn) emailToggleBtn.style.display = 'inline-block';
            if (githubBtn) {
                githubBtn.style.display = 'inline-block';
                setUnavailable(githubBtn, 'Connect with GitHub', true);
            }
            if (discordBtn) {
                discordBtn.style.display = 'inline-block';
                discordBtn.onclick = () => this.signInWithDiscord();
            }
            if (statusText) statusText.textContent = 'Sync your library across devices';
        }
    }
}

export const authManager = new AuthManager();
