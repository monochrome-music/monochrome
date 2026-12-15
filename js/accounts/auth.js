// js/accounts/auth.js
import { showNotification } from '../notifications.js';
import { AUTH_BASE_URL, authClient } from './config.js';

const LEGACY_AUTH_TOKEN_KEY = 'monochrome-auth-token';
const NATIVE_OAUTH_HANDLED_URLS_KEY = 'monochrome-native-oauth-handled-urls';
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

function authError(error) {
    const wrapped = new Error(error?.message || 'Request Failed');
    wrapped.code = error?.code;
    return wrapped;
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
    if (!response.ok) throw new Error(`Session Check Failed: ${response.status}`);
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

class AuthManager {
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
            showNotification(`Sign In Failed: ${nativeOAuthError}`, 'error');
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
        if (launchEvent?.url) void this.handleNativeOAuthCallback(launchEvent.url);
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

    async _signInSocial(provider) {
        try {
            const isNative = isCapacitorNative();
            const callbackURL = isNative ? getNativeOAuthCallbackURL() : window.location.origin + '/index.html';
            const errorCallbackURL = callbackURL;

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
                throw new Error(`Unexpected Response From Auth Server: ${JSON.stringify(data)}`);
            }

            await authClient.signIn.social({
                provider,
                callbackURL: window.location.origin + '/index.html',
                errorCallbackURL: window.location.origin + '/index.html',
            });
        } catch (error) {
            console.error('Login failed:', error);
            showNotification(`Sign In Failed: ${error.message}`, 'error');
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

    _completeSignIn(data) {
        storeAuthToken(data?.token);
        this.user = normalizeUser(data.user);
        this.updateUI(this.user);
        this.authListeners.forEach((listener) => listener(this.user));
        return this.user;
    }

    async signInWithEmail(email, password) {
        try {
            const { data, error } = await authClient.signIn.email({ email, password });
            if (error) throw authError(error);

            return this._completeSignIn(data);
        } catch (error) {
            if (error.code !== 'EMAIL_NOT_VERIFIED') {
                console.error('Email Login failed:', error);
                showNotification(`Sign In Failed: ${error.message}`, 'error');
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
        if (!response.ok) throw authError({ ...data, message: getErrorMessage(data, 'Verification Failed') });
        return this._completeSignIn(data);
    }

    async signUpWithEmail(email, password) {
        try {
            const { data, error } = await authClient.signUp.email({
                email,
                password,
                name: email.split('@')[0],
            });
            if (error) throw authError(error);

            return this._completeSignIn(data);
        } catch (error) {
            if (error.code !== 'EMAIL_NOT_VERIFIED') {
                console.error('Sign Up failed:', error);
                showNotification(`Sign Up Failed: ${error.message}`, 'error');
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
            showNotification(`Password Reset Email Sent to ${email}`, 'success');
        } catch (error) {
            console.error('Password reset failed:', error);
            showNotification(`The Reset Email Could Not Be Sent. ${error.message}`, 'error');
            throw error;
        }
    }

    async resetPassword(token, password, confirmPassword) {
        if (password !== confirmPassword) {
            throw new Error('The Passwords Do Not Match. Enter the Same Password Twice.');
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
        const options = document.getElementById('auth-buttons-container');
        if (!options) return;

        // Behind the sign-in gate nobody reaches this page signed out
        const isSignedIn = !!user || !!window.__AUTH_GATE__;
        options.hidden = isSignedIn;
        document.getElementById('account-signed-in').hidden = !isSignedIn;
        document.getElementById('account-privacy').hidden = isSignedIn;
        document.getElementById('auth-status').textContent = user
            ? `Signed In as ${user.email}`
            : isSignedIn
              ? 'Signed In'
              : 'Sign In to Sync Your Library Across Devices.';

        const clearCloudBtn = document.getElementById('auth-clear-cloud-btn');
        if (clearCloudBtn) clearCloudBtn.closest('.setting-item').hidden = !user;

        // The server already chose the database
        const customDbBtn = document.getElementById('custom-db-btn');
        if (customDbBtn) {
            customDbBtn.closest('.setting-item').hidden = !!window.__AUTH_GATE__ && !!window.__POCKETBASE_URL__;
        }

        const setUnavailable = (btn, label, unavailable) => {
            if (!btn) return;
            btn.disabled = unavailable;
            const span = btn.querySelector('span');
            if (span) {
                span.textContent = unavailable ? `${label} (Temporarily Unavailable)` : label;
            }
            if (unavailable) {
                btn.title = 'Temporarily Unavailable';
            } else {
                btn.removeAttribute('title');
            }
        };

        const isDefaultAuth = AUTH_BASE_URL === 'https://api.monochrome.st';
        setUnavailable(
            document.getElementById('auth-connect-btn'),
            'Continue with Google',
            !isSignedIn && isDefaultAuth
        );
        setUnavailable(
            document.getElementById('auth-github-btn'),
            'Continue with GitHub',
            !isSignedIn && isDefaultAuth
        );

        if (options.dataset.bound) return;
        options.dataset.bound = 'true';
        document.getElementById('auth-connect-btn').addEventListener('click', () => {
            if (!document.getElementById('auth-connect-btn').disabled) void this.signInWithGoogle();
        });
        document.getElementById('auth-github-btn').addEventListener('click', () => {
            if (!document.getElementById('auth-github-btn').disabled) void this.signInWithGitHub();
        });
        document.getElementById('auth-discord-btn').addEventListener('click', () => this.signInWithDiscord());
        document.getElementById('auth-sign-out-btn').addEventListener('click', () => this.signOut());
    }
}

export const authManager = new AuthManager();
