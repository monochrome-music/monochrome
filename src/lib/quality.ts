export type Quality = 'LOSSLESS' | 'HIGH' | 'LOW';

export const QUALITY_PRIORITY: readonly Quality[] = ['LOSSLESS', 'HIGH', 'LOW'];

const QUALITY_TOKENS: Record<Quality, readonly string[]> = {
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

const sanitizeToken = (value: string): string =>
    value
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_');

export const normalizeQualityToken = (value: string | null | undefined): Quality | null => {
    if (!value || typeof value !== 'string') return null;
    const token = sanitizeToken(value);
    for (const quality of QUALITY_PRIORITY) {
        if (QUALITY_TOKENS[quality].includes(token)) return quality;
    }
    return null;
};
