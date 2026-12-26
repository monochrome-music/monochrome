// functions/_shared/tidalMetaApi.js
import { fetchUpstream } from './upstream.js';

const TIDAL_API_BASE_URL = 'https://api.tidal.com';

const BLOCKED_COPYRIGHT_TERMS = [
    'emVl',
    'em1j',
    'emluZyBtdXNpYw==',
    'ZXRjIGJvbGx5d29vZA==',
    'Ym9sbHl3b29kIG11c2lj',
    'ZXNzZWw=',
    'emluZGFnaQ==',
].map((encoded) => atob(encoded));

/**
 * Checks whether a copyright string matches restricted distributor rules.
 *
 * @param {string|{ text?: string }|null|undefined} copyright
 * @returns {boolean}
 */
export function isBlockedCopyright(copyright) {
    const text = typeof copyright === 'string' ? copyright : copyright?.text;
    return Boolean(text) && BLOCKED_COPYRIGHT_TERMS.some((term) => text.toLowerCase().includes(term));
}

/**
 * Formats a Tidal image identifier into a CDN URL.
 *
 * @param {string} id
 * @param {string} [size='1280']
 * @returns {string}
 */
export function getTidalCoverUrl(id, size = '1280') {
    if (!id) return '';
    const formattedId = String(id).replace(/-/g, '/');
    return `https://resources.tidal.com/images/${formattedId}/${size}x${size}.jpg`;
}

/**
 * Direct Tidal OAuth client for edge link-preview hydration when configured via env secrets.
 */
export class TidalMetaAPI {
    /** The access token goes to `baseUrl`, so it is Tidal itself unless the deployment names its own proxy. */
    constructor(clientId, clientSecret, baseUrl) {
        this.baseUrl = (baseUrl || TIDAL_API_BASE_URL).replace(/\/+$/, '');
        this.clientId = clientId || '';
        this.clientSecret = clientSecret || '';
    }

    isConfigured() {
        return Boolean(this.clientId && this.clientSecret);
    }

    async getToken() {
        if (!this.isConfigured()) {
            throw new Error('Tidal credentials are not configured in environment variables');
        }
        const params = new URLSearchParams({
            client_id: this.clientId,
            client_secret: this.clientSecret,
            grant_type: 'client_credentials',
        });
        const res = await fetchUpstream('https://auth.tidal.com/v1/oauth2/token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                Authorization: 'Basic ' + btoa(`${this.clientId}:${this.clientSecret}`),
            },
            body: params,
        });
        if (!res.ok) throw new Error(`Token request failed: ${res.status}`);
        const data = await res.json();
        return data.access_token;
    }

    async fetchJson(path, params = {}) {
        const token = await this.getToken();
        const u = new URL(`${this.baseUrl}${path}`);
        Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, String(v)));
        const res = await fetchUpstream(u.href, {
            headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error(`Tidal API error: ${res.status}`);
        return res.json();
    }

    getTrackMetadata(id) {
        return this.fetchJson(`/v1/tracks/${encodeURIComponent(id)}/`, { countryCode: 'US' });
    }

    async getStreamUrl(id) {
        const data = await this.fetchJson(`/v1/tracks/${encodeURIComponent(id)}/playbackinfo`, {
            audioquality: 'LOW',
            playbackmode: 'STREAM',
            assetpresentation: 'FULL',
            countryCode: 'US',
        });
        return data.url || data.streamUrl;
    }

    getAlbumMetadata(id) {
        return this.fetchJson(`/v1/albums/${encodeURIComponent(id)}`, { countryCode: 'US' });
    }

    getArtistMetadata(id) {
        return this.fetchJson(`/v1/artists/${encodeURIComponent(id)}`, { countryCode: 'US' });
    }

    getPlaylistMetadata(id) {
        return this.fetchJson(`/v1/playlists/${encodeURIComponent(id)}`, { countryCode: 'US' });
    }

    getCoverUrl(id, size = '1280') {
        return getTidalCoverUrl(id, size);
    }

    getArtistPictureUrl(id, size = '750') {
        return getTidalCoverUrl(id, size);
    }
}

/**
 * Proxy instance fallback metadata client for edge link-preview rendering.
 */
export class ServerMetaAPI {
    constructor(instances = []) {
        this.instances = instances;
    }

    async fetchWithRetry(relativePath) {
        if (this.instances.length === 0) {
            throw new Error('No API instances configured.');
        }

        let lastError = null;
        for (const baseUrl of this.instances) {
            const url = baseUrl.endsWith('/') ? `${baseUrl}${relativePath.substring(1)}` : `${baseUrl}${relativePath}`;
            try {
                const response = await fetchUpstream(url);
                if (response.ok) return response;
                lastError = new Error(`Request failed with status ${response.status}`);
            } catch (error) {
                lastError = error;
            }
        }
        throw lastError || new Error(`All API instances failed for: ${relativePath}`);
    }

    async getTrackMetadata(id) {
        const response = await this.fetchWithRetry(`/info/?id=${encodeURIComponent(id)}`);
        const json = await response.json();
        const data = json.data || json;
        const items = Array.isArray(data) ? data : [data];
        const found = items.find((i) => i.id == id || (i.item && i.item.id == id));
        if (found) return found.item || found;
        throw new Error('Track metadata not found');
    }

    async getStreamUrl(id) {
        const response = await this.fetchWithRetry(`/stream?id=${encodeURIComponent(id)}&quality=LOW`);
        const data = await response.json();
        return data.url || data.streamUrl;
    }

    async getAlbumMetadata(id) {
        const encoded = encodeURIComponent(id);
        try {
            const response = await this.fetchWithRetry(`/album/${encoded}`);
            return await response.json();
        } catch {
            const response = await this.fetchWithRetry(`/album?id=${encoded}`);
            return await response.json();
        }
    }

    async getArtistMetadata(id) {
        const response = await this.fetchWithRetry(`/artist/?id=${encodeURIComponent(id)}`);
        return await response.json();
    }

    async getPlaylistMetadata(id) {
        const encoded = encodeURIComponent(id);
        try {
            const response = await this.fetchWithRetry(`/playlist/${encoded}`);
            return await response.json();
        } catch {
            const response = await this.fetchWithRetry(`/playlist?id=${encoded}`);
            return await response.json();
        }
    }

    getCoverUrl(id, size = '1280') {
        return getTidalCoverUrl(id, size);
    }

    getArtistPictureUrl(id, size = '750') {
        return getTidalCoverUrl(id, size);
    }
}

/**
 * Fetches metadata using direct Tidal API credentials from env when present, then ServerMetaAPI.
 *
 * @template T
 * @param {Record<string, any>} env
 * @param {(api: TidalMetaAPI | ServerMetaAPI) => Promise<T>} loader
 * @returns {Promise<{ api: TidalMetaAPI | ServerMetaAPI | null, result: T | null }>}
 */
export async function fetchWithTidalFallback(env, loader) {
    const directApi = new TidalMetaAPI(env?.TIDAL_CLIENT_ID, env?.TIDAL_CLIENT_SECRET, env?.TIDAL_API_BASE_URL);
    if (directApi.isConfigured()) {
        try {
            const result = await loader(directApi);
            return { api: directApi, result };
        } catch (directError) {
            console.warn('Direct Tidal API metadata fetch failed, falling back to proxies:', directError);
        }
    }

    const configuredInstances = String(env?.MONOCHROME_API_INSTANCES || '')
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item && !/\.squid\.wtf/i.test(item));
    const fallbackApi = new ServerMetaAPI(configuredInstances);
    try {
        const result = await loader(fallbackApi);
        return { api: fallbackApi, result };
    } catch (fallbackError) {
        console.error('Fallback metadata fetch failed:', fallbackError);
        return { api: null, result: null };
    }
}
