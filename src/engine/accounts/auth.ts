import { i18n } from '@/i18n';
import type { AuthUser } from '../types';
import { authClient } from './client';
import { authBaseUrl, getAuthToken, setAuthToken } from './config';

export type AuthProvider = 'discord' | 'github' | 'google';

export interface AuthSession {
    user: AuthUser;
}

export class AuthError extends Error {
    constructor(
        message: string,
        readonly code?: string
    ) {
        super(message);
        this.name = 'AuthError';
    }
}

export interface RawUser {
    id?: unknown;
    name?: unknown;
    email?: unknown;
    image?: unknown;
}

const OAUTH_KEYS = ['oauth', 'userId', 'secret', 'error'];

export const toUser = (raw: RawUser | null | undefined): AuthUser | null => {
    if (!raw || (typeof raw.id !== 'string' && typeof raw.id !== 'number')) return null;
    const email = typeof raw.email === 'string' && raw.email ? raw.email : null;
    return {
        id: String(raw.id),
        name:
            typeof raw.name === 'string' && raw.name
                ? raw.name
                : (email?.split('@')[0] ?? i18n.t('engine.account.defaultName')),
        email,
        image: typeof raw.image === 'string' && raw.image ? raw.image : null,
    };
};

const readOAuthParams = (href: string): URLSearchParams => {
    const url = new URL(href);
    if (OAUTH_KEYS.some((key) => url.searchParams.has(key))) return url.searchParams;
    return new URLSearchParams(url.hash.slice(1));
};

export const consumeOAuthRedirect = (): void => {
    const params = readOAuthParams(window.location.href);
    if (!OAUTH_KEYS.some((key) => params.has(key))) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    const error = params.get('error');
    if (error) {
        const description = params.get('error_description');
        throw new AuthError(description ? `${error}: ${description}` : error);
    }
    const secret = params.get('secret');
    if (secret) setAuthToken(secret);
};

const sessionFromToken = async (signal?: AbortSignal): Promise<AuthSession | null> => {
    const token = getAuthToken();
    if (!token) return null;
    const response = await fetch(`${authBaseUrl()}/api/me`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
        signal,
    });
    signal?.throwIfAborted();
    if (response.status === 401) {
        setAuthToken(null);
        return null;
    }
    if (!response.ok) throw new AuthError(`Session check failed: ${response.status}`);
    const data = (await response.json()) as { user?: RawUser } | null;
    const user = toUser(data?.user);
    return user ? { user } : null;
};

export const getSession = async (signal?: AbortSignal): Promise<AuthSession | null> => {
    const { data } = await authClient().getSession({ fetchOptions: { signal } });
    signal?.throwIfAborted();
    const user = toUser(data?.user);
    return user ? { user } : sessionFromToken(signal);
};

export const signIn = async (provider: AuthProvider): Promise<void> => {
    const callbackURL = `${window.location.origin}/`;
    const { error } = await authClient().signIn.social({ provider, callbackURL, errorCallbackURL: callbackURL });
    if (error) throw new AuthError(error.message || `Sign-in with ${provider} failed`);
};

export const signOut = async (): Promise<void> => {
    try {
        await authClient().signOut();
    } finally {
        setAuthToken(null);
    }
};
