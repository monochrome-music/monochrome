import { createAuthClient } from 'better-auth/client';
import { i18n } from '@/i18n';
import { parseJson } from '@/lib/json';
import { ApiError } from '../api/errors';
import { authBaseUrl, dataBaseUrl, getAuthToken } from './config';

let client: ReturnType<typeof createAuthClient> | null = null;
let clientBase = '';

export const authClient = (): ReturnType<typeof createAuthClient> => {
    const base = authBaseUrl();
    if (!client || clientBase !== base) {
        client = createAuthClient({ baseURL: `${base.replace(/\/+$/, '')}/api/auth` });
        clientBase = base;
    }
    return client;
};

const errorMessage = (data: unknown, text: string, status: number): string => {
    if (data && typeof data === 'object') {
        const { message, error } = data as { message?: unknown; error?: unknown };
        if (typeof message === 'string' && message) return message;
        if (typeof error === 'string' && error) return error;
    }
    return text || i18n.t('engine.account.errors.server', { status });
};

const call = async <T>(base: string, path: string, init: RequestInit = {}): Promise<T> => {
    const token = getAuthToken();
    const url = `${base}${path}`;
    const response = await fetch(url, {
        credentials: 'include',
        ...init,
        headers: {
            ...(init.body ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...init.headers,
        },
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        let data: unknown;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            data = text;
        }
        throw new ApiError(errorMessage(data, text, response.status), response.status, url);
    }
    return (response.status === 204 ? null : parseJson(await response.text())) as T;
};

export const authApi = <T>(path: string, init?: RequestInit): Promise<T> => call<T>(authBaseUrl(), path, init);

export const dataApi = <T>(path: string, init?: RequestInit): Promise<T> => call<T>(dataBaseUrl(), path, init);
