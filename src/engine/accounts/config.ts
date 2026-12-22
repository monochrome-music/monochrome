import { readString } from '../storage/local';

declare global {
    interface Window {
        __AUTH_URL__?: string;
        __POCKETBASE_URL__?: string;
    }
}

const DEFAULT_BASE_URL = 'https://api.monochrome.st';
const TOKEN_KEY = 'monochrome-auth-token';

const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i;

export const withScheme = (address: string): string => {
    const value = address.trim();
    if (!value || /^[a-z][a-z\d+.-]*:\/\//i.test(value)) return value;
    return `${LOOPBACK.test(value) ? 'http' : 'https'}://${value.replace(/^\/+/, '')}`;
};

export const authBaseUrl = (): string =>
    withScheme(readString('monochrome-auth-url') || window.__AUTH_URL__ || '') || DEFAULT_BASE_URL;

const customDataUrl = (): string =>
    withScheme(window.__POCKETBASE_URL__ || readString('monochrome-pocketbase-url') || '')
        .replace(/\/_?\/*$/, '')
        .replace(/\/+$/, '');

export const hasCustomDatabase = (): boolean => customDataUrl() !== '';

export const dataBaseUrl = (): string => customDataUrl() || DEFAULT_BASE_URL;

export const getAuthToken = (): string => readString(TOKEN_KEY) ?? '';

export const setAuthToken = (token: string | null | undefined): void => {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
};

export const authSocketUrl = (path: string, base = authBaseUrl()): string => {
    const url = new URL(base);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.pathname = `${url.pathname.replace(/\/+$/, '')}${path}`;
    url.search = '';
    url.hash = '';
    return url.toString();
};
