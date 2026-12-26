/** Quality tokens of the catalog sources: normalising, ranking, and wording them. */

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
