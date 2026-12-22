import { listenStream, resolveCatalogId } from './source-picker.js';
import { ensurePlaybackSession, withPlaybackSession } from './playback-session.js';
import { tracksStreamerAPI } from './tracks-api.js';
import { APICache } from './cache.js';
import { resolveImageUrl } from './coverImages.js';
import { delay } from './scheduling.js';
import { COVER_PLACEHOLDER, isLegacyCover, legacyCoverUrl } from './covers.js';
import { devModeSettings } from './storage.js';

import { catalogRecords } from './api/catalogRecords.js';
import { catalogSearch } from './api/search.js';
import { catalogCollections } from './api/collections.js';
import { catalogStreams } from './api/streams.js';
import { trackDownload } from './api/trackDownload.js';

export class LosslessAPI {
    constructor(settings, deps = {}) {
        this.settings = settings;
        this.sourcePicker = deps.sourcePicker || { listenStream, resolveCatalogId };
        this.playbackSession = deps.playbackSession || { ensurePlaybackSession, withPlaybackSession };
        this.tracksAPI = deps.tracksStreamerAPI || tracksStreamerAPI;
        this.cache = new APICache({
            maxSize: 200,
            ttl: 1000 * 60 * 30,
        });
        this.streamCache = new Map();
        this._combinedSearchUnavailable = false;

        setInterval(
            async () => {
                await this.cache.clearExpired();
                this.pruneStreamCache();
            },
            1000 * 60 * 5
        );
    }

    pruneStreamCache() {
        if (this.streamCache.size > 50) {
            const entries = Array.from(this.streamCache.entries());
            const toDelete = entries.slice(0, entries.length - 50);
            toDelete.forEach(([key]) => this.streamCache.delete(key));
        }
    }

    usesSingleUsePlaybackUrls() {
        return false;
    }

    async fetchWithRetry(relativePath, options = {}) {
        const type = options.type || 'api';
        const getInstances = async (forceRefresh = false) => {
            if (forceRefresh && this.settings && typeof this.settings.refreshInstances === 'function') {
                try {
                    await this.settings.refreshInstances();
                } catch (refreshError) {
                    console.warn('Failed to refresh API instances from uptime workers:', refreshError);
                }
            }

            let instances = await this.settings.getInstances(type);
            if (options.userInstancesOnly) {
                instances = instances.filter((i) => i.isUser);
                if (instances.length === 0) {
                    throw new Error(`No user API instances configured for type: ${type}`);
                }
            } else if (instances.length === 0) {
                throw new Error(`No API instances configured for type: ${type}`);
            }

            if (options.minVersion) {
                instances = instances.filter((instance) => {
                    if (!instance.version) return false;
                    return parseFloat(instance.version) >= parseFloat(options.minVersion);
                });
                if (instances.length === 0) {
                    throw new Error(
                        `No API instances configured for type: ${type} with minVersion: ${options.minVersion}`
                    );
                }
            }

            if (options.allowedDomains) {
                instances = instances.filter((instance) => {
                    const url = typeof instance === 'string' ? instance : instance.url;
                    return options.allowedDomains.some((domain) => url.includes(domain));
                });
                if (instances.length === 0) {
                    throw new Error(
                        `No API instances configured for type: ${type} matching allowedDomains: ${options.allowedDomains.join(', ')}`
                    );
                }
            }

            return instances;
        };

        const tryInstances = async (instances) => {
            const maxTotalAttempts = instances.length * 2; // Allow some retries across instances
            let lastError = null;
            let missingCount = 0;
            let instanceIndex = Math.floor(Math.random() * instances.length);

            for (let attempt = 1; attempt <= maxTotalAttempts; attempt++) {
                const instance = instances[instanceIndex % instances.length];
                const baseUrl = typeof instance === 'string' ? instance : instance.url;

                const targetUrl = baseUrl.endsWith('/')
                    ? `${baseUrl}${relativePath.substring(1)}`
                    : `${baseUrl}${relativePath}`;

                const url = targetUrl;

                try {
                    const response = await fetch(url, { signal: options.signal });

                    if (response.status === 429) {
                        console.warn(`Rate limit hit on ${baseUrl}. Trying next instance...`);
                        instanceIndex++;
                        await delay(500);
                        continue;
                    }

                    if (response.ok) {
                        return response;
                    }

                    if (response.status === 401) {
                        const errorData = await response
                            .clone()
                            .json()
                            .catch(() => null);
                        if (errorData?.subStatus === 11002) {
                            console.warn(`Auth failed on ${baseUrl}. Trying next instance...`);
                            instanceIndex++;
                            continue;
                        }
                    }

                    if (response.status >= 500) {
                        console.warn(`Server error ${response.status} on ${baseUrl}. Trying next instance...`);
                        instanceIndex++;
                        continue;
                    }

                    lastError = new Error(`Request failed with status ${response.status}`);
                    lastError.status = response.status;
                    instanceIndex++;
                    // Asking every server once is enough to know that a record does not exist
                    if (response.status === 404 && ++missingCount >= instances.length) throw lastError;
                } catch (error) {
                    if (error.name === 'AbortError' || error.status === 404) throw error;
                    lastError = error;
                    console.warn(`Network error on ${baseUrl}: ${error.message}. Trying next instance...`);
                    instanceIndex++;
                    await delay(200);
                }
            }

            throw lastError || new Error(`All API instances failed for: ${relativePath}`);
        };

        if (devModeSettings.isEnabled()) {
            const devBaseUrl = devModeSettings.getUrl().replace(/\/+$/, '');
            const url = devBaseUrl + (relativePath.startsWith('/') ? relativePath : '/' + relativePath);

            if (import.meta.env.DEV) {
                console.log('[dev-mode]', url);
            }

            const response = await fetch(url, { signal: options.signal });
            if (!response.ok) {
                throw new Error(`Dev mode request failed: ${response.status} ${response.statusText}`);
            }
            return response;
        }

        const isStreamingRequest = type === 'streaming';
        const isUserInstancesOnly = !!options.userInstancesOnly;

        try {
            return await tryInstances(await getInstances(false));
        } catch (error) {
            if (isStreamingRequest || isUserInstancesOnly || error.status === 404) {
                throw error;
            }
        }

        try {
            return await tryInstances(await getInstances(true));
        } catch (error) {
            if (/^No (user )?API instances configured/.test(error?.message || '')) {
                throw new Error(
                    'The Music Catalog Is Not Responding. Try Again Later, or Check Your Servers in Settings.',
                    { cause: error }
                );
            }
            throw error;
        }
    }

    getCoverUrl(id, size = '320') {
        if (isLegacyCover(id)) return legacyCoverUrl(id, size);
        return resolveImageUrl(id, size) || COVER_PLACEHOLDER;
    }

    getArtistPictureUrl(id, size = '320') {
        if (isLegacyCover(id)) return legacyCoverUrl(id, size);
        return resolveImageUrl(id, size) || COVER_PLACEHOLDER;
    }

    /** Animated covers have no public host of their own, so only full URLs count. */
    getVideoCoverUrl(imageId) {
        return /^(?:https?:|blob:|assets\/)/.test(imageId || '') ? imageId : null;
    }

    async clearCache() {
        await this.cache.clear();
        this.streamCache.clear();
    }

    getCacheStats() {
        return {
            ...this.cache.getCacheStats(),
            streamUrls: this.streamCache.size,
        };
    }
}

Object.assign(LosslessAPI.prototype, catalogRecords, catalogSearch, catalogCollections, catalogStreams, trackDownload);
