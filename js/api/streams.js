import { normalizeQualityToken } from '../utils.js';
import { devModeSettings } from '../storage.js';

/** Finds the first truthy value stored under a key, however deeply it is nested. */
export function findNestedValue(source, key) {
    if (!source || typeof source !== 'object') return null;
    if (source[key]) return source[key];
    for (const value of Object.values(source)) {
        const found = findNestedValue(value, key);
        if (found) return found;
    }
    return null;
}

const QUALITY_KEYWORDS = ['flac', 'lossless', 'hi-res', 'high'];

/** The URL whose text names the best quality, or the first one when none does. */
function pickBestUrl(urls) {
    const rank = (url) => {
        const text = String(url ?? '').toLowerCase();
        const index = QUALITY_KEYWORDS.findIndex((keyword) => text.includes(keyword));
        return index === -1 ? QUALITY_KEYWORDS.length : index;
    };
    return [...urls].sort((a, b) => rank(a) - rank(b))[0];
}

/** Track lookup and stream resolution. */
export const catalogStreams = {
    parseTrackLookup(data) {
        const entries = Array.isArray(data) ? data : [data];
        let track, info, originalTrackUrl;

        for (const entry of entries) {
            if (!entry || typeof entry !== 'object') continue;

            if (!track && 'duration' in entry) {
                track = entry;
                continue;
            }

            if (!info && 'manifest' in entry) {
                info = entry;
                continue;
            }

            if (!originalTrackUrl && 'OriginalTrackUrl' in entry) {
                const candidate = entry.OriginalTrackUrl;
                if (typeof candidate === 'string') {
                    originalTrackUrl = candidate;
                }
            }
        }

        if (!track || !info) {
            throw new Error('Malformed track response');
        }

        return { track, info, originalTrackUrl };
    },

    extractStreamUrlFromManifest(manifest) {
        if (!manifest) return null;

        try {
            let decoded;
            if (typeof manifest === 'string') {
                try {
                    decoded = atob(manifest);
                } catch {
                    decoded = manifest;
                }
            } else if (typeof manifest === 'object') {
                return Array.isArray(manifest.urls) ? pickBestUrl(manifest.urls) : null;
            } else {
                return null;
            }

            // Check if it's a DASH manifest (XML)
            if (decoded.includes('<MPD')) {
                const blob = new Blob([decoded], { type: 'application/dash+xml' });
                return URL.createObjectURL(blob);
            }

            try {
                const parsed = JSON.parse(decoded);
                if (Array.isArray(parsed?.urls)) return pickBestUrl(parsed.urls);
            } catch {
                const match = decoded.match(/https?:\/\/[\w\-.~:?#[@!$&'()*+,;=%/]+/);
                return match ? match[0] : null;
            }
        } catch (error) {
            console.error('Failed to decode manifest:', error);
            return null;
        }
    },

    normalizeTrackResponse(apiResponse) {
        if (!apiResponse || typeof apiResponse !== 'object') {
            return apiResponse;
        }

        // unwrap { version, data } if present
        const raw = apiResponse.data ?? apiResponse;

        // fabricate the track object expected by parseTrackLookup
        const trackStub = {
            duration: raw.duration ?? 0,
            id: raw.trackId ?? null,
        };

        // return exactly what parseTrackLookup expects
        return [trackStub, raw];
    },

    getTrackManifestFormats(quality) {
        switch (normalizeQualityToken(quality) || quality) {
            case 'DOLBY_ATMOS_EAC3_HIGH':
            case 'DOLBY_ATMOS_EAC3_LOW':
                return ['EAC3_JOC'];
            case 'HI_RES_LOSSLESS':
                return ['FLAC_HIRES'];
            case 'LOSSLESS':
                return ['FLAC'];
            case 'HIGH':
                return ['AACLC'];
            case 'LOW':
                return ['HEAACV1'];
            default:
                return ['FLAC'];
        }
    },

    getAdaptiveTrackManifestFormats() {
        return ['FLAC_HIRES', 'FLAC', 'AACLC', 'HEAACV1', 'EAC3_JOC'];
    },

    getAudioQualityFromManifestFormats(formats = []) {
        if (formats.includes('EAC3_JOC')) return 'DOLBY_ATMOS_EAC3_HIGH';
        if (formats.includes('FLAC_HIRES')) return 'HI_RES_LOSSLESS';
        if (formats.includes('FLAC')) return 'LOSSLESS';
        if (formats.includes('AACLC')) return 'HIGH';
        if (formats.includes('HEAACV1')) return 'LOW';
        return null;
    },

    async normalizeTrackManifestResponse(apiResponse, quality) {
        if (!apiResponse || typeof apiResponse !== 'object') {
            return apiResponse;
        }

        const raw = apiResponse.data?.data ?? apiResponse.data ?? apiResponse;
        const attributes = raw?.attributes ?? {};
        const manifestUrl = attributes.uri;

        if (!manifestUrl) {
            throw new Error('Malformed track manifests response');
        }

        const manifestResponse = await fetch(manifestUrl);
        if (!manifestResponse.ok) {
            throw new Error(`Failed to fetch signed track manifest: HTTP ${manifestResponse.status}`);
        }

        const manifestText = await manifestResponse.text();
        const manifestMimeType =
            manifestResponse.headers.get('content-type') ||
            (manifestText.includes('<MPD') ? 'application/dash+xml' : 'application/octet-stream');
        const normalizedQuality =
            this.getAudioQualityFromManifestFormats(attributes.formats) || normalizeQualityToken(quality) || 'HIGH';

        const isHiRes = normalizedQuality === 'HI_RES_LOSSLESS';
        const isLossless = normalizedQuality === 'LOSSLESS' || isHiRes;
        const trackNorm = attributes.trackAudioNormalizationData || {};
        const albumNorm = attributes.albumAudioNormalizationData || {};

        const info = {
            trackId: Number(raw.id) || null,
            assetPresentation: attributes.trackPresentation || 'FULL',
            audioQuality: normalizedQuality,
            manifestMimeType,
            manifestHash: attributes.hash || '',
            manifest: btoa(manifestText),
            bitDepth: isHiRes ? 24 : isLossless ? 16 : undefined,
            sampleRate: isHiRes ? 96000 : isLossless ? 44100 : undefined,
            replayGain: trackNorm.replayGain,
            trackReplayGain: trackNorm.replayGain,
            trackPeakAmplitude: trackNorm.peakAmplitude,
            albumReplayGain: albumNorm.replayGain,
            albumPeakAmplitude: albumNorm.peakAmplitude,
            formats: attributes.formats || [],
        };

        const trackStub = {
            duration: raw.duration ?? 0,
            id: Number(raw.id) || null,
        };

        return [trackStub, info];
    },

    async getTrackMetadata(id) {
        const cacheKey = `meta_${id}`;
        const cached = await this.cache.get('track', cacheKey);
        if (cached) return cached;

        const response = await this.fetchWithRetry(`/info/?id=${id}`, { type: 'api' });
        const json = await response.json();
        const data = json.data || json;

        let track;
        const items = Array.isArray(data) ? data : [data];
        const found = items.find((i) => i.id == id || (i.item && i.item.id == id));

        if (found) {
            track = this.prepareTrack(found.item || found);
            await this.cache.set('track', cacheKey, track);
            return track;
        }

        throw new Error('Track metadata not found');
    },

    async getTrackFromDevMode(id, quality = 'LOSSLESS') {
        const devBaseUrl = devModeSettings.getUrl().replace(/\/+$/, '');
        const requestedQuality = normalizeQualityToken(quality) || quality || 'LOSSLESS';
        const params = new URLSearchParams({
            id: String(id),
            quality: requestedQuality,
            adaptive: 'false',
        });
        for (const format of this.getTrackManifestFormats(quality)) {
            params.append('formats', format);
        }

        const url = `${devBaseUrl}/trackManifests/?${params.toString()}`;
        if (import.meta.env.DEV) {
            console.log('[dev-mode]', url);
        }
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Dev mode request failed: ${response.status} ${response.statusText}`);
        }
        const jsonResponse = await response.json();
        return this.parseTrackLookup(await this.normalizeTrackManifestResponse(jsonResponse, quality));
    },

    async getTrack(id, quality = 'LOSSLESS', { adaptive = false } = {}) {
        const cacheKey = `${id}_${quality}_${adaptive ? 'adaptive' : 'fixed'}`;
        const cached = await this.cache.get('track', cacheKey);
        if (cached) return cached;

        const requestedQuality = normalizeQualityToken(quality) || quality || 'LOSSLESS';
        const params = new URLSearchParams({
            id: String(id),
            quality: requestedQuality,
            adaptive: String(adaptive),
        });
        const formats = adaptive ? this.getAdaptiveTrackManifestFormats() : this.getTrackManifestFormats(quality);
        for (const format of formats) {
            params.append('formats', format);
        }

        let response;
        let jsonResponse;
        let result;

        try {
            response = await this.fetchWithRetry(`/trackManifests/?${params.toString()}`, { type: 'streaming' });
            jsonResponse = await response.json();
            result = this.parseTrackLookup(await this.normalizeTrackManifestResponse(jsonResponse, quality));
        } catch (_manifestErr) {
            const trackParams = new URLSearchParams({
                id: String(id),
                quality: requestedQuality,
            });
            response = await this.fetchWithRetry(`/track/?${trackParams.toString()}`, { type: 'streaming' });
            jsonResponse = await response.json();
            const playbackInfo = jsonResponse.data || jsonResponse;
            result = this.parseTrackLookup([{ id: Number(id), duration: 0 }, playbackInfo]);
        }

        await this.cache.set('track', cacheKey, result);
        return result;
    },

    async canPlayLegacyStream(_trackInfo = null) {
        return false;
    },

    escapeXml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    },

    async getStreamUrl(id, quality = 'LOSSLESS', options = {}) {
        const cacheKey = `stream_info_${id}_${quality}`;
        // The backend picks the source; `options.exclude` lists sources that already failed here.
        const exclude = options?.exclude || [];

        if (!devModeSettings.isEnabled()) await this.playbackSession.ensurePlaybackSession();

        if (!exclude.length && this.streamCache.has(cacheKey)) {
            const cached = this.streamCache.get(cacheKey);
            return cached?.url ? { ...cached, url: this.playbackSession.withPlaybackSession(cached.url) } : cached;
        }

        if (devModeSettings.isEnabled()) {
            const lookup = await this.getTrackFromDevMode(id, quality);
            let streamUrl;
            if (lookup.originalTrackUrl) {
                streamUrl = lookup.originalTrackUrl;
            } else if (lookup.info?.manifest) {
                streamUrl = this.extractStreamUrlFromManifest(lookup.info.manifest);
            }
            if (!streamUrl) {
                throw new Error('Could not resolve stream URL from dev mode');
            }
            const result = {
                url: streamUrl,
                rgInfo: lookup.info
                    ? {
                          trackReplayGain: lookup.info.trackReplayGain || lookup.info.replayGain,
                          trackPeakAmplitude: lookup.info.trackPeakAmplitude || lookup.info.peakAmplitude,
                          albumReplayGain: lookup.info.albumReplayGain,
                          albumPeakAmplitude: lookup.info.albumPeakAmplitude,
                      }
                    : null,
            };
            this.streamCache.set(cacheKey, result);
            return result;
        }

        const track = options?.track || (id ? await this.getTrackMetadata(id).catch(() => null) : null);
        const cid = await this.sourcePicker.resolveCatalogId(id, track, this.tracksAPI, quality);
        if (!cid) throw new Error(`Could not resolve stream URL for track ID: ${id}`);

        try {
            const picked = await this.sourcePicker.pickStream(cid, quality, { track, exclude });
            if (picked) {
                if (!exclude.length) this.streamCache.set(cacheKey, picked);
                return picked;
            }
        } catch (err) {
            console.warn('[source-picker] unavailable, using default source:', err);
            if (!exclude.length && /^\d{17,20}$/.test(cid)) {
                const direct = this.tracksAPI.getStreamUrl(cid, quality, { track });
                if (direct?.url) return { ...direct, provider: 'default', source: 'default' };
            }
        }
        const error = new Error(`No source has track ID: ${id}`);
        error.code = 'NO_SOURCE';
        throw error;
    },

    async getVideoStreamUrl(id) {
        const cacheKey = `video_stream_${id}`;

        if (this.streamCache.has(cacheKey)) {
            return this.streamCache.get(cacheKey);
        }

        const lookup = await this.getVideo(id);

        let streamUrl;

        const manifest = findNestedValue(lookup, 'manifest') || findNestedValue(lookup, 'Manifest');
        if (manifest) {
            streamUrl = this.extractStreamUrlFromManifest(manifest);
        }

        if (!streamUrl) {
            streamUrl =
                findNestedValue(lookup, 'OriginalTrackUrl') ||
                findNestedValue(lookup, 'originalTrackUrl') ||
                findNestedValue(lookup, 'url') ||
                findNestedValue(lookup, 'streamUrl') ||
                findNestedValue(lookup, 'manifestUrl');
        }

        if (!streamUrl) {
            throw new Error(`Could not resolve video stream URL for ID: ${id}`);
        }

        this.streamCache.set(cacheKey, streamUrl);
        return streamUrl;
    },
};
