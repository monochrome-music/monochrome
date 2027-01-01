import { delay, isAbortError } from '@/lib/async';
import { getSetting } from '../storage/settings';
import { DEV_MODE_DEFAULT_URL, SETTINGS } from '../storage/settings-schema';
import { ApiError, NotFoundError } from './errors';

export const API_ROOT = 'https://api.jukebox.work';
/** Stands in for API_ROOT's catalog, discovery and playback while our own servers are down. Point it back at API_ROOT afterwards. */
export const MUSIC_ROOT = 'https://api.spectrima.org/api';
const CATALOG_URL = `${MUSIC_ROOT}/catalog`;

const RETRYABLE = new Set([502, 503, 504]);

export interface RequestOptions {
    signal?: AbortSignal;
}

export const fetchWithRetry = async (url: string, init: RequestInit = {}, retries = 2): Promise<Response> => {
    let lastError: unknown = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            const response = await fetch(url, {
                ...init,
                headers: { Accept: 'application/json', ...init.headers },
            });
            if (RETRYABLE.has(response.status) && attempt < retries) {
                await delay(200 * (attempt + 1));
                continue;
            }
            return response;
        } catch (error) {
            if (isAbortError(error)) throw error;
            lastError = error;
            if (attempt < retries) await delay(200 * (attempt + 1));
        }
    }
    throw lastError instanceof Error ? lastError : new Error(`Failed to fetch ${url}`);
};

export const getJson = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
    const response = await fetchWithRetry(url, init);
    if (response.status === 404) throw new NotFoundError(url);
    if (!response.ok) throw new ApiError(`Request failed with status ${response.status}`, response.status, url);
    return (await response.json()) as T;
};

export const withMetadataSource = (url: string): string =>
    getSetting(SETTINGS.mdbMetadata) ? `${url}${url.includes('?') ? '&' : '?'}meta=mdb` : url;

const catalogUrl = (path: string): string => {
    if (!getSetting(SETTINGS.devMode)) return withMetadataSource(`${CATALOG_URL}${path}`);
    const base = getSetting(SETTINGS.devModeUrl).trim() || DEV_MODE_DEFAULT_URL;
    return `${base.replace(/\/+$/, '')}${path}`;
};

export const catalogJson = <T>(path: string, { signal }: RequestOptions = {}): Promise<T> =>
    getJson<T>(catalogUrl(path), { signal });
