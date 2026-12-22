//js/utils.js
import { modernSettings } from './ModernSettings.js';
import { toSeconds } from './duration.js';
import { qualityBadgeSettings, coverArtSizeSettings, trackDateSettings } from './storage.js';

export const REPEAT_MODE = {
    OFF: 0,
    ALL: 1,
    ONE: 2,
};

const QUALITY_PRIORITY = ['LOSSLESS', 'HIGH', 'LOW'];

// No source serves Hi-Res or Atmos tiers; legacy tokens (stored settings, catalogue tags) fold into LOSSLESS.
const QUALITY_TOKENS = {
    LOSSLESS: [
        'LOSSLESS',
        'HIFI',
        'HD',
        'HI_RES_LOSSLESS',
        'HIRES_LOSSLESS',
        'HIRESLOSSLESS',
        'HIFI_PLUS',
        'HI_RES_FLAC',
        'HI_RES',
        'HIRES',
        'MASTER',
        'MASTER_QUALITY',
        'MQA',
        'UHD',
        'ULTRAHD',
        'DOLBY_ATMOS',
        'DOLBY_ATMOS_EAC3_HIGH',
        'DOLBY_ATMOS_EAC3_LOW',
        'DOLBY_ATMOS_AC4_HIGH',
        'DOLBY_ATMOS_AC4_LOW',
        'ATMOS',
        'EAC3_JOC',
    ],
    HIGH: ['HIGH', 'HIGH_QUALITY', 'SD', 'SD_HIGH', 'SD_MEDIUM'],
    LOW: ['LOW', 'LOW_QUALITY', 'LD', 'SD_LOW'],
};

export const RATE_LIMIT_ERROR_MESSAGE = 'Too Many Requests. Please Wait a Moment and Try Again.';

export const formatTime = (seconds) => {
    if (typeof seconds === 'string') seconds = toSeconds(seconds);
    if (isNaN(seconds)) return '0:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) {
        return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
};

export const getTrackYearDisplay = (track) => {
    const useAlbumYear = trackDateSettings.useAlbumYear();
    const releaseDate = useAlbumYear
        ? track?.album?.releaseDate || track?.streamStartDate
        : track?.streamStartDate || track?.album?.releaseDate;
    if (!releaseDate) return '';
    const date = new Date(releaseDate);
    return isNaN(date.getTime()) ? '' : ` • ${date.getFullYear()}`;
};

export const createPlaceholder = (text, isLoading = false) => {
    return `<div class="placeholder-text ${isLoading ? 'loading' : ''}">${escapeHtml(String(text ?? ''))}</div>`;
};

export const trackDataStore = new WeakMap();

export const sanitizeForFilename = (value) => {
    if (!value) return 'Unknown';
    return value
        .replace(/[\\/:*?"<>|]/g, '_')
        .replace(/\s+/g, ' ')
        .trim();
};

/**
 * Sanitizes a single path component (no slashes allowed in the output).
 * Invalid filesystem characters are replaced with underscores.
 */
const sanitizeForPathComponent = (value) => {
    if (!value) return 'Unknown';
    return value
        .replace(/[\\/:*?"<>|]/g, '_')
        .replace(/\s+/g, ' ')
        .trim();
};

/**
 * Like {@link formatTemplate} but allows `/` in the template for nested
 * directory structures.  Each path component has invalid characters replaced,
 * the path is normalised to forward-slash separators, and empty components,
 * `.`, and `..` segments are stripped.
 */
export const formatPathTemplate = (template, data) => {
    let result = replaceTokens(template, {
        discNumber: String(Number(data.discNumber || 1)),
        trackNumber: data.trackNumber ? String(data.trackNumber).padStart(2, '0') : '00',
        artist: sanitizeForPathComponent(data.artist || 'Unknown Artist'),
        title: sanitizeForPathComponent(data.title || 'Unknown Title'),
        album: sanitizeForPathComponent(data.album || 'Unknown Album'),
        albumArtist: sanitizeForPathComponent(data.albumArtist || 'Unknown Artist'),
        albumTitle: sanitizeForPathComponent(data.albumTitle || 'Unknown Album'),
        year: sanitizeForPathComponent(String(data.year || 'Unknown')),
    });

    // Normalise separators, collapse duplicates, strip . and ..
    return result
        .replace(/\\/g, '/')
        .split('/')
        .map((p) => p.trim())
        .filter((p) => p !== '' && p !== '.' && p !== '..')
        .join('/');
};

/**
 * Detects audio format from DataView of first bytes
 * @param {DataView} view - DataView of first 12 bytes of audio file
 * @param {string} mimeType - MIME type from blob
 * @returns {string|null} - Format: 'flac', 'mp4', 'mp3', or null
 */
export const detectAudioFormat = (view, mimeType = '') => {
    // Check for FLAC signature: "fLaC" (0x66 0x4C 0x61 0x43)
    if (
        view.byteLength >= 4 &&
        view.getUint8(0) === 0x66 && // f
        view.getUint8(1) === 0x4c && // L
        view.getUint8(2) === 0x61 && // a
        view.getUint8(3) === 0x43 // C
    ) {
        return 'flac';
    }

    // Check for OGG signature: "OggS" (0x4F 0x67 0x67 0x53)
    if (
        view.byteLength >= 4 &&
        view.getUint8(0) === 0x4f && // O
        view.getUint8(1) === 0x67 && // g
        view.getUint8(2) === 0x67 && // g
        view.getUint8(3) === 0x53 // S
    ) {
        return 'ogg';
    }

    // Check for MP4/M4A signature: "ftyp" at offset 4
    if (
        view.byteLength >= 8 &&
        view.getUint8(4) === 0x66 && // f
        view.getUint8(5) === 0x74 && // t
        view.getUint8(6) === 0x79 && // y
        view.getUint8(7) === 0x70 // p
    ) {
        return 'mp4';
    }

    // Check for MP3 signature: ID3 tag or MPEG frame sync
    if (
        view.byteLength >= 3 &&
        view.getUint8(0) === 0x49 && // I
        view.getUint8(1) === 0x44 && // D
        view.getUint8(2) === 0x33 // 3
    ) {
        return 'mp3';
    }

    // Detect RIFF/WAVE by "RIFF" at offset 0 and "WAVE" at offset 8 (only in dev mode)
    if (
        import.meta.env.DEV &&
        view.byteLength >= 12 &&
        view.getUint8(0) === 0x52 && // R
        view.getUint8(1) === 0x49 && // I
        view.getUint8(2) === 0x46 && // F
        view.getUint8(3) === 0x46 && // F
        view.getUint8(8) === 0x57 && // W
        view.getUint8(9) === 0x41 && // A
        view.getUint8(10) === 0x56 && // V
        view.getUint8(11) === 0x45 // E
    ) {
        return 'wav';
    }

    // Check for MPEG frame sync (0xFF 0xFB or 0xFF 0xFA)
    if (view.byteLength >= 2 && view.getUint8(0) === 0xff && (view.getUint8(1) & 0xe0) === 0xe0) {
        return 'mp3';
    }

    if (
        view.byteLength >= 7 &&
        view.getUint8(0) === 0x23 &&
        view.getUint8(1) === 0x45 &&
        view.getUint8(2) === 0x58 &&
        view.getUint8(3) === 0x54 &&
        view.getUint8(4) === 0x4d &&
        view.getUint8(5) === 0x33 &&
        view.getUint8(6) === 0x55
    ) {
        return 'm3u8';
    }

    if (view.byteLength >= 188 && view.getUint8(0) === 0x47 && view.getUint8(188) === 0x47) {
        return 'ts';
    }

    // Fallback to MIME type
    if (mimeType === 'audio/flac') return 'flac';
    if (mimeType === 'audio/ogg') return 'ogg';
    if (mimeType === 'audio/mp4' || mimeType === 'audio/x-m4a') return 'mp4';
    if (mimeType === 'audio/mp3' || mimeType === 'audio/mpeg') return 'mp3';

    return null;
};

/**
 * Detects actual audio format from blob signature
 * @param {Blob} blob - Audio blob to analyze
 * @returns {Promise<string>} - Extension: 'flac', 'm4a', 'mp3', or fallback based on mime
 */
export const getExtensionFromBlob = async (blob) => {
    const buffer = await blob.slice(0, 12).arrayBuffer();
    const view = new DataView(buffer);

    const format = detectAudioFormat(view, blob.type);

    if (format === 'mp4') {
        if (blob.type.includes('video')) return 'mp4';
        return 'm4a';
    }
    if (format) return format;

    if (blob.type.includes('video')) return 'mp4';
    if (blob.type === 'audio/flac') return 'flac';
    if (blob.type === 'audio/ogg') return 'ogg';
    if (blob.type === 'audio/mp4' || blob.type === 'audio/x-m4a') return 'mp4';
    if (blob.type === 'audio/mp3' || blob.type === 'audio/mpeg') return 'mp3';

    return 'flac';
};

const getExtensionForQuality = (quality) => {
    switch (quality) {
        case 'LOW':
        case 'HIGH':
            return 'm4a';
        default:
            return 'flac';
    }
};

export const buildTrackFilename = (track, quality, extension = null, overrideNumber = null) => {
    const template = modernSettings.filenameTemplate;
    const ext = extension || getExtensionForQuality(quality);

    const artistName = track.artist?.name || track.artists?.[0]?.name || 'Unknown Artist';

    const data = {
        discNumber: getTrackDiscNumber(track) || 1,
        trackNumber: overrideNumber ?? track.trackNumber,
        artist: artistName,
        title: getTrackTitle(track),
        album: track.album?.title,
    };

    return formatTemplate(template, data) + '.' + ext;
};

const sanitizeToken = (value) => {
    if (!value) return '';
    return value
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_');
};

export const normalizeQualityToken = (value) => {
    if (!value) return null;

    const token = sanitizeToken(value);

    for (const [quality, aliases] of Object.entries(QUALITY_TOKENS)) {
        if (aliases.includes(token)) {
            return quality;
        }
    }
    return null;
};

// Nearly every song is FLAC, so lists pass `hasPlainLossless: false` and mark only the exceptions
export const createQualityBadgeHTML = (track, { hasPlainLossless = true } = {}) => {
    if (!track || !qualityBadgeSettings.isEnabled()) return '';

    const playbackInfo = track.playbackQualityInfo || track;
    const derivedQuality = deriveTrackQuality(track);
    const hasDetailedLosslessInfo =
        (playbackInfo.bitDepth || playbackInfo.bit_depth) &&
        (playbackInfo.sampleRateHz ||
            playbackInfo.sample_rate_hz ||
            playbackInfo.sampleRate ||
            playbackInfo.sample_rate);
    if (hasDetailedLosslessInfo) {
        const badgeText = formatQualityBadgeText(playbackInfo, null, derivedQuality);
        if (badgeText) {
            return `<span class="quality-badge quality-hires" data-tooltip="${escapeHtml(badgeText)}">${escapeHtml(badgeText)}</span>`;
        }
    }

    if (
        derivedQuality === 'LOSSLESS' ||
        track?.audioQuality === 'LOSSLESS' ||
        track?.mediaMetadata?.tags?.includes('LOSSLESS') ||
        track?.album?.mediaMetadata?.tags?.includes('LOSSLESS')
    ) {
        return hasPlainLossless ? '<span class="quality-badge quality-hires" data-tooltip="FLAC">FLAC</span>' : '';
    }

    if (derivedQuality === 'HIGH' || derivedQuality === 'LOW') {
        return '<span class="quality-badge quality-hires" data-tooltip="AAC">AAC</span>';
    }

    return '';
};

const deriveQualityFromTags = (rawTags) => {
    if (!Array.isArray(rawTags)) return null;

    const candidates = [];
    for (const tag of rawTags) {
        if (typeof tag !== 'string') continue;
        const normalized = normalizeQualityToken(tag);
        if (normalized && !candidates.includes(normalized)) {
            candidates.push(normalized);
        }
    }

    return pickBestQuality(candidates);
};

export const pickBestQuality = (candidates) => {
    let best = null;
    let bestRank = Infinity;

    for (const candidate of candidates) {
        if (!candidate) continue;
        const rank = QUALITY_PRIORITY.indexOf(candidate);
        const currentRank = rank === -1 ? Infinity : rank;

        if (currentRank < bestRank) {
            best = candidate;
            bestRank = currentRank;
        }
    }

    return best;
};

export const deriveTrackQuality = (track) => {
    if (!track) return null;

    const candidates = [
        deriveQualityFromTags(track.mediaMetadata?.tags),
        deriveQualityFromTags(track.album?.mediaMetadata?.tags),
        deriveQualityFromTags(track.mediaTags),
        deriveQualityFromTags(track.album?.mediaTags),
        normalizeQualityToken(track.audioQuality),
    ];

    return pickBestQuality(candidates);
};

export const formatQualityBadgeText = (streamInfo, activeVariant, fallbackQuality = null) => {
    const bitDepth = Number(streamInfo?.bitDepth ?? streamInfo?.bit_depth) || null;
    const sampleRateHz =
        Number(
            streamInfo?.sampleRateHz ?? streamInfo?.sample_rate_hz ?? streamInfo?.sampleRate ?? streamInfo?.sample_rate
        ) || null;
    const bitrateKbps =
        streamInfo?.bitrateKbps ||
        (activeVariant?.audioBandwidth ? Math.round(activeVariant.audioBandwidth / 1000) : null);
    const rawCodec = (streamInfo?.codec || activeVariant?.audioCodec || '').toLowerCase();
    const quality = String(streamInfo?.quality || fallbackQuality || '').toUpperCase();

    const isExplicitLossy =
        streamInfo?.lossless === false ||
        rawCodec.includes('mp3') ||
        rawCodec.includes('aac') ||
        rawCodec.includes('mp4a') ||
        rawCodec.includes('opus');

    const isLossless =
        !isExplicitLossy &&
        (streamInfo?.lossless === true || rawCodec.includes('flac') || quality === 'LOSSLESS' || quality === 'HD');

    if (isLossless || rawCodec.includes('flac') || (!rawCodec && !isExplicitLossy && quality === 'LOSSLESS')) {
        if (bitDepth && sampleRateHz) {
            const sampleRateKHz =
                sampleRateHz >= 1000
                    ? sampleRateHz % 1000 === 0
                        ? (sampleRateHz / 1000).toString()
                        : (sampleRateHz / 1000).toFixed(1)
                    : sampleRateHz.toString();
            const isHiRes = bitDepth > 16 || sampleRateHz > 48000;
            return `${isHiRes ? 'HD' : 'FLAC'} ${bitDepth}/${sampleRateKHz}`;
        }

        return 'FLAC';
    }

    // Non-lossless (MP3, AAC, Opus, etc.)
    let codecName = 'AAC';
    if (rawCodec.includes('mp3')) {
        codecName = 'MP3';
    } else if (rawCodec.includes('opus')) {
        codecName = 'Opus';
    } else if (rawCodec.includes('aac') || rawCodec.includes('mp4a')) {
        codecName = 'AAC';
    } else if (rawCodec) {
        codecName = rawCodec.toUpperCase();
    }

    if (bitrateKbps) {
        return `${codecName} ${bitrateKbps}k`;
    }
    return codecName;
};

export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const hasExplicitContent = (item) => {
    return item?.explicit === true || item?.explicitLyrics === true;
};

export const isTrackUnavailable = (track) => {
    if (!track) return true;
    if (track.isLocal) return false;
    // AllowStreaming false or StreamReady false usually mean unavailable
    // title === 'Unavailable' is also a strong indicator from the user's example
    return track.allowStreaming === false || track.streamReady === false || track.title === 'Unavailable';
};

export const debounce = (func, wait) => {
    let timeout;
    function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    }
    executedFunction.cancel = () => {
        clearTimeout(timeout);
        timeout = undefined;
    };
    return executedFunction;
};

const REPORT_SENSITIVE_KEY = /(authorization|cookie|password|secret|token|jwt|api.?key|decryption|manifest|url)/i;

function sanitizeErrorReportDetails(value, seen = new WeakSet()) {
    if (value instanceof Error) {
        return { name: value.name, message: value.message };
    }
    if (typeof value === 'string') {
        return value
            .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
            .replace(/([?&](?:token|key|signature|jwt|authorization)=)[^&\s]+/gi, '$1[redacted]');
    }
    if (!value || typeof value !== 'object') return value;
    if (seen.has(value)) return '[circular]';
    seen.add(value);

    if (Array.isArray(value)) return value.map((item) => sanitizeErrorReportDetails(item, seen));

    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
            key,
            REPORT_SENSITIVE_KEY.test(key) ? '[redacted]' : sanitizeErrorReportDetails(item, seen),
        ])
    );
}

export function buildErrorReportUrl(message, details = null) {
    const title = `[Bug] ${String(message || 'Unexpected error')}`.slice(0, 120);
    const context = {
        page:
            typeof location !== 'undefined'
                ? `${location.origin}${location.pathname}${location.hash || ''}`
                : 'unknown',
        browser: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
        platform: typeof navigator !== 'undefined' ? navigator.platform || 'unknown' : 'unknown',
        language: typeof navigator !== 'undefined' ? navigator.language || 'unknown' : 'unknown',
        viewport: typeof window !== 'undefined' ? `${window.innerWidth || 0}x${window.innerHeight || 0}` : 'unknown',
        // eslint-disable-next-line no-undef
        commit: typeof __COMMIT_HASH__ !== 'undefined' ? __COMMIT_HASH__ : 'dev',
    };
    const sanitized = details ? sanitizeErrorReportDetails(details) : null;
    let diagnosticJson = sanitized ? JSON.stringify(sanitized, null, 2) : 'No additional diagnostic data captured.';
    if (diagnosticJson.length > 6000) diagnosticJson = `${diagnosticJson.slice(0, 6000)}\n… (truncated)`;
    const body = [
        '### Error',
        String(message || 'Unexpected error'),
        '',
        '### Environment',
        ...Object.entries(context).map(([key, value]) => `- ${key}: ${value}`),
        '',
        '### Diagnostic details',
        '```json',
        diagnosticJson,
        '```',
        '',
        '### Steps to reproduce',
        '1. ',
    ].join('\n');
    const url = new URL('https://github.com/monochrome-music/monochrome/issues/new');
    url.searchParams.set('title', title);
    url.searchParams.set('body', body);
    return url.toString();
}

export const escapeHtml = (unsafe) => {
    if (typeof unsafe !== 'string') return unsafe;
    return unsafe
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
};

export const decodeHtml = (html) => {
    if (!html) return '';
    if (typeof DOMParser !== 'undefined') {
        const doc = new DOMParser().parseFromString(String(html), 'text/html');
        return doc.body?.textContent || '';
    }
    return String(html);
};

export const getTrackTitle = (track, { fallback = 'Unknown Title' } = {}) => {
    if (!track?.title) return fallback;
    return track?.version ? `${track.title} (${track.version})` : track.title;
};

export const getTrackArtists = (track = {}, { fallback = 'Unknown Artist' } = {}) => {
    if (track?.artists?.length) {
        return track.artists.map((artist) => artist?.name).join(', ');
    }

    return fallback;
};

export const getTrackArtistsHTML = (track = {}, { fallback = 'Unknown Artist' } = {}) => {
    const artists = track?.artists?.length ? track.artists : track?.artist ? [track.artist] : [];
    if (artists.length) {
        return artists
            .map((artist) => {
                if (typeof artist === 'string') return escapeHtml(artist);
                const name = escapeHtml(artist?.name || 'Unknown Artist');
                const sheetId = track.trackerInfo?.sheetId;
                if (sheetId && (track.isTracker || String(track.id).startsWith('tracker-'))) {
                    return `<a class="artist-link" href="/unreleased/${encodeURIComponent(sheetId)}">${name}</a>`;
                }
                if (artist?.id == null) return name;
                return `<a class="artist-link" href="/artist/${encodeURIComponent(artist.id)}">${name}</a>`;
            })
            .join(', ');
    }

    return fallback;
};

/** True when a credit names this artist, by ID or by name. */
export const isSameArtist = (credit, artist) => {
    if (!credit || !artist) return false;
    if (credit.id != null && artist.id != null && String(credit.id) === String(artist.id)) return true;
    const name = (typeof credit === 'string' ? credit : credit.name)?.trim().toLowerCase();
    return Boolean(name) && name === artist.name?.trim().toLowerCase();
};

/** Splits the credits of an item into the artist whose page is open and everyone else. */
export const getOtherArtists = (item, pageArtist) => {
    const credits = item?.artists?.length ? item.artists : item?.artist ? [item.artist] : [];
    const others = credits.filter((credit) => !isSameArtist(credit, pageArtist));
    return { others, isCredited: others.length < credits.length };
};

/** The line under a track title. It never repeats what the page heading already says. */
export const getTrackSubtitleHTML = (track, { artist: pageArtist = null, showAlbum = false } = {}) => {
    if (track._playCount) return [getTrackArtistsHTML(track), formatCount(track._playCount, 'Play')].join(' • ');
    if (track.isPodcast) {
        const published = new Date(typeof track.dateAdded === 'number' ? track.dateAdded * 1000 : track.dateAdded);
        return track.dateAdded && !isNaN(published.getTime())
            ? published.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
            : '';
    }

    const year = getTrackYearDisplay(track).replace(' • ', '');
    if (!pageArtist) return [getTrackArtistsHTML(track), year].filter(Boolean).join(' • ');

    const { others, isCredited } = getOtherArtists(track, pageArtist);
    const names = others.length ? getTrackArtistsHTML({ ...track, artists: others }) : '';
    const album =
        showAlbum && track.album?.title && track.album.id != null
            ? `<a class="artist-link" href="/album/${encodeURIComponent(track.album.id)}">${escapeHtml(track.album.title)}</a>`
            : '';
    return [album, names && isCredited ? `With ${names}` : names, showAlbum ? year : ''].filter(Boolean).join(' • ');
};

const formatTemplate = (template, data) =>
    replaceTokens(template, {
        discNumber: String(Number(data.discNumber || 1)),
        trackNumber: data.trackNumber ? String(data.trackNumber).padStart(2, '0') : '00',
        artist: sanitizeForFilename(data.artist || 'Unknown Artist'),
        title: sanitizeForFilename(data.title || 'Unknown Title'),
        album: sanitizeForFilename(data.album || 'Unknown Album'),
        albumArtist: sanitizeForFilename(data.albumArtist || 'Unknown Artist'),
        albumTitle: sanitizeForFilename(data.albumTitle || 'Unknown Album'),
        year: data.year || 'Unknown',
    });

export const calculateTotalDuration = (tracks) => {
    if (!Array.isArray(tracks) || tracks.length === 0) return 0;
    return tracks.reduce((total, track) => total + toSeconds(track?.duration), 0);
};

/**
 * Formats a count with its noun, for example "1 Track" or "12 Tracks".
 *
 * @param {number} count
 * @param {string} noun Singular noun in Title Case
 */
export const formatCount = (count, noun) => `${Number(count).toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;

export const formatDuration = (seconds) => {
    if (!seconds || isNaN(seconds)) return '0 min';

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
        return `${hours} hr ${minutes} min`;
    }
    return `${minutes} min`;
};

const coverCache = new Map();

function resizeImageBlob(blob, size) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(blob);
        img.onload = () => {
            URL.revokeObjectURL(url);
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, size, size);
            canvas.toBlob(
                (resizedBlob) => {
                    if (resizedBlob) resolve(resizedBlob);
                    else reject(new Error('Canvas toBlob failed'));
                },
                blob.type || 'image/jpeg',
                0.9
            );
        };
        img.onerror = (e) => {
            URL.revokeObjectURL(url);
            reject(e);
        };
        img.src = url;
    });
}

/**
 * Fetches and caches cover art as a Blob
 * @param {Object} api - API instance with getCoverUrl method
 * @param {string} coverId - ID of the cover art to fetch
 * @returns {Promise<Blob|null>} - Cover art blob or null if not available
 */
export async function getCoverBlob(api, coverId) {
    if (!coverId) return null;

    let sizeStr = coverArtSizeSettings.getSize();

    if (sizeStr.includes('x')) {
        sizeStr = sizeStr.split('x')[0];
    }

    let requestedSize = parseInt(sizeStr, 10);
    if (isNaN(requestedSize) || requestedSize <= 0) requestedSize = 1280;

    const cacheKey = `${coverId}-${requestedSize}`;
    if (coverCache.has(cacheKey)) return coverCache.get(cacheKey);

    // Only these sizes are guaranteed to exist upstream
    const supportedSizes = [80, 160, 320, 640, 1280];
    let fetchSize = 1280;

    const bestSize = supportedSizes.find((s) => s >= requestedSize);
    if (bestSize) {
        fetchSize = bestSize;
    }

    const fetchWithProxy = async (url) => {
        try {
            const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(url)}`;
            const response = await fetch(proxyUrl);
            if (response.ok) return await response.blob();
        } catch (e) {
            console.warn('Proxy fetch failed:', e);
        }
        return null;
    };

    let blob = null;
    try {
        const url = api.getCoverUrl(coverId, fetchSize.toString());
        // Try direct fetch first
        const response = await fetch(url);
        if (response.ok) {
            blob = await response.blob();
        } else {
            // If direct fetch fails (e.g. 404 from SW due to CORS), try proxy
            blob = await fetchWithProxy(url);
        }
    } catch {
        // Network error (CORS rejection not handled by SW), try proxy
        const url = api.getCoverUrl(coverId, fetchSize.toString());
        blob = await fetchWithProxy(url);
    }

    if (blob) {
        if (fetchSize !== requestedSize) {
            try {
                blob = await resizeImageBlob(blob, requestedSize);
            } catch (e) {
                console.warn('Failed to resize cover art, using original size:', e);
            }
        }
        coverCache.set(cacheKey, blob);
        return blob;
    }
    return null;
}

/**
 * Resolves a catalogue image reference to a URL. Catalogue responses carry full URLs or bare image UUIDs.
 * Returns null when the reference has no known host, so callers can choose their own fallback.
 */
export function resolveImageUrl(reference, size = '320') {
    if (typeof reference !== 'string') return null;
    if (/^(?:https?:|blob:|data:|\/|assets\/)/.test(reference)) return reference;
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(reference)) return null;
    return `https://resources.tidal.com/images/${reference.replaceAll('-', '/')}/${size}x${size}.jpg`;
}

/**
 * Positions a menu element relative to a point or an anchor rectangle,
 * ensuring it stays within the viewport and becomes scrollable if too tall.
 * @param {HTMLElement} menu - The menu element to position
 * @param {number} x - X coordinate (clientX)
 * @param {number} y - Y coordinate (clientY)
 * @param {DOMRect} [anchorRect] - Optional anchor element rectangle
 * @param {() => void} [onDismiss] - Optional menu-specific cleanup
 */
export function positionMenu(menu, x, y, anchorRect = null, onDismiss = null) {
    // Temporarily show to measure dimensions
    menu.style.visibility = 'hidden';
    menu.style.display = 'block';
    menu.style.maxHeight = '';
    menu.style.overflowY = '';

    const menuWidth = menu.offsetWidth;
    const menuHeight = menu.offsetHeight;
    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;

    let left = x;
    let top = y;

    if (anchorRect) {
        // Adjust horizontal position if it overflows right
        if (left + menuWidth > windowWidth - 10) {
            left = Math.max(10, anchorRect.right - menuWidth);
        }
        // Adjust vertical position if it overflows bottom
        if (top + menuHeight > windowHeight - 10) {
            top = Math.max(10, anchorRect.top - menuHeight - 5);
        }
    } else {
        // Adjust horizontal position if it overflows right
        if (left + menuWidth > windowWidth - 10) {
            left = Math.max(10, windowWidth - menuWidth - 10);
        }
        // Adjust vertical position if it overflows bottom
        if (top + menuHeight > windowHeight - 10) {
            top = Math.max(10, y - menuHeight);
        }
    }

    // Final checks to ensure it's not off-screen at the top or left
    if (left < 10) left = 10;
    if (top < 10) top = 10;

    // If it's still too tall for the viewport, make it scrollable
    // We measure again because max-height might be needed
    const currentMenuHeight = menu.offsetHeight;
    if (top + currentMenuHeight > windowHeight - 10) {
        menu.style.maxHeight = `${windowHeight - top - 10}px`;
        menu.style.overflowY = 'auto';
    }

    menu.style.top = `${top}px`;
    menu.style.left = `${left}px`;
    menu.style.visibility = 'visible';
    menu.onMenuDismiss = onDismiss;
    enableMenuKeyboard(menu);
}

/** Moves focus into an open menu and lets arrow keys, Home, End, Enter and Escape drive it. */
function enableMenuKeyboard(menu) {
    const getItems = () =>
        [...menu.querySelectorAll('li:not(.separator), button')].filter((item) => item.offsetParent && !item.disabled);
    const opener = document.activeElement;
    menu.setAttribute('role', 'menu');
    for (const item of getItems()) {
        item.setAttribute('role', 'menuitem');
        item.tabIndex = -1;
    }
    getItems()[0]?.focus({ preventScroll: true });
    menu.menuOpener = menu.contains(opener) ? menu.menuOpener : opener;

    if (menu.dataset.keyboardBound) return;
    menu.dataset.keyboardBound = 'true';
    menu.addEventListener('keydown', (e) => {
        const items = getItems();
        const index = items.indexOf(document.activeElement);
        const targets = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 };
        if (e.key in targets) {
            items.at(targets[e.key] % items.length)?.focus();
        } else if (e.key === 'Enter' || e.key === ' ') {
            document.activeElement.click();
        } else if (e.key === 'Escape' || e.key === 'Tab') {
            if (menu.onMenuDismiss) menu.onMenuDismiss();
            else {
                menu.style.display = 'none';
                menu.menuOpener?.focus?.();
            }
        } else {
            return;
        }
        if (e.key !== 'Tab') e.preventDefault();
        e.stopPropagation();
    });
}

export async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
        } catch {
            ok = false;
        }
        ta.remove();
        return ok;
    }
}

export const getShareUrl = (path) => {
    const origin = window.location.origin;
    const isApp =
        window.NL_MODE || window.__TAURI_INTERNALS__ || !/^https?:/.test(origin) || /tauri\.localhost$/.test(origin);
    const baseUrl = isApp ? 'https://monochrome.st' : origin;
    const safePath = path.startsWith('/') ? path : `/${path}`;
    return `${baseUrl}${safePath}`;
};

/**
 * Builds a full artist array by combining the track's listed artists
 * with any featured artists parsed from the title (feat./with).
 */
export function getFullArtistArray(track) {
    const knownArtists =
        Array.isArray(track.artists) && track.artists.length > 0
            ? track.artists.map((a) => (typeof a === 'string' ? a : a.name) || '').filter(Boolean)
            : track.artist?.name
              ? [track.artist.name]
              : [];

    // Parse featured artists from title, e.g. "Song (feat. A, B & C)" or "(with X & Y)"
    // Note: splitting on '&' may incorrectly fragment compound artist names like "Simon & Garfunkel".
    const featPattern = /\(\s*(?:feat\.?|ft\.?|with)\s+(.+?)\s*\)/gi;
    const allFeatArtists = [...(track.title?.matchAll(featPattern) ?? [])].flatMap((m) =>
        m[1]
            .split(/\s*[,&]\s*/)
            .map((s) => s.trim())
            .filter(Boolean)
    );
    if (allFeatArtists.length > 0) {
        const knownLower = new Set(knownArtists.map((n) => n.toLowerCase()));
        for (const feat of allFeatArtists) {
            if (!knownLower.has(feat.toLowerCase())) {
                knownArtists.push(feat);
                knownLower.add(feat.toLowerCase());
            }
        }
    }

    return knownArtists;
}

/**
 * Builds a full artist string by combining the track's listed artists
 * with any featured artists parsed from the title (feat./with).
 */
export function getFullArtistString(track) {
    const knownArtists = getFullArtistArray(track);

    return knownArtists.join('; ') || null;
}

export function getMimeType(data) {
    if (data.length >= 2 && data[0] === 0xff && data[1] === 0xd8) return 'image/jpeg';
    if (data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47)
        return 'image/png';
    return 'image/jpeg';
}

/**
 * Retrieves the cover ID or image URL for a track
 * @param {Object} track - The track object
 * @param {Object} [track.album] - The album object associated with the track
 * @param {string} [track.album.cover] - The album cover ID or URL
 * @param {string} [track.album.coverId] - The album cover ID
 * @param {string} [track.album.image] - The album image URL
 * @param {string} [track.cover] - The track cover ID or URL
 * @param {string} [track.coverId] - The track cover ID
 * @param {string} [track.image] - The track image URL
 * @returns {string|null} The cover ID or image URL, or null if none is available
 */
export function getTrackCoverId(track) {
    return (
        track.album?.cover ||
        track.cover ||
        track.image ||
        track.album?.coverId ||
        track.coverId ||
        track.album?.image ||
        null
    );
}

/**
 * Converts a value to a positive integer.
 * @param {*} value - The value to convert to a positive integer.
 * @returns {number|null} The parsed positive integer, or null if the value is not a finite positive number.
 */
function toPositiveInt(value) {
    const parsed = parseInt(value, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Extracts the disc number from a track object by checking multiple possible property names.
 * @param {Object} track - The track object to extract the disc number from.
 * @returns {number|null} The disc number as a positive integer, or null if no valid disc number is found.
 */
export function getTrackDiscNumber(track) {
    const candidates = [
        track?.volumeNumber,
        track?.discNumber,
        track?.mediaNumber,
        track?.media_number,
        track?.volume,
        track?.disc,
        track?.volume?.number,
        track?.disc?.number,
        track?.media?.number,
        track?.disc,
        track?.disc_no,
        track?.discNo,
        track?.disc_number,
        track?.mediaMetadata?.discNumber,
    ];

    for (const candidate of candidates) {
        const parsed = toPositiveInt(candidate);
        if (parsed) return parsed;
    }
    return null;
}

/**
 * Executes a function with a fallback error handler.
 * Works with both synchronous and asynchronous callbacks.
 *
 * If the callback returns a Promise, the result will also be a Promise.
 *
 * @template T
 * @param {() => T | Promise<T>} fn Function to execute
 * @param {(error: unknown) => T | Promise<T>} onError Error handler
 * @returns {T | Promise<T>}
 */
export function tryCatch(fn, onError) {
    try {
        const result = fn();

        if (result instanceof Promise) {
            return result.catch(onError);
        }

        return result;
    } catch (err) {
        return onError(err);
    }
}

/**
 * Replace `{token}` placeholders in a template string.
 *
 * Replacement values are inserted verbatim and are NOT reprocessed,
 * preventing cascading replacements if values contain token patterns.
 *
 * @param {string} template The input string containing tokens like `{tokenName}`
 * @param {Record<string, string>} tokens An object of tokens to replace and the replacement values.
 * @returns {string} The string with valid tokens replaced
 */
export function replaceTokens(template, tokens) {
    return template.replace(/{([^{}]+)}/g, (match, key) => {
        return key in tokens ? tokens[key] : match;
    });
}

/**
 * Updates a button's visible label text without wiping child SVG icons.
 * @param {HTMLElement | null} button
 * @param {string} label
 */
export function setButtonLabel(button, label) {
    if (!button) return;
    const textEl = button.querySelector('span');
    if (textEl) {
        textEl.textContent = label;
    } else {
        button.textContent = label;
    }
}
