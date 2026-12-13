export const replaceTokens = (template: string, tokens: Readonly<Record<string, string>>): string =>
    template.replace(/{([^{}]+)}/g, (match, key: string) => (key in tokens ? (tokens[key] ?? match) : match));

export const sanitizeForFilename = (value: string | null | undefined): string => {
    if (!value) return 'Unknown';
    return value
        .replace(/[\\/:*?"<>|]/g, '_')
        .replace(/\s+/g, ' ')
        .trim();
};

interface TemplateData {
    discNumber?: number | string | null;
    trackNumber?: number | string | null;
    artist?: string | null;
    title?: string | null;
    album?: string | null;
    albumArtist?: string | null;
    albumTitle?: string | null;
    year?: number | string | null;
}

const templateTokens = (data: TemplateData): Record<string, string> => ({
    discNumber: String(Number(data.discNumber || 1)),
    trackNumber: data.trackNumber ? String(data.trackNumber).padStart(2, '0') : '00',
    artist: sanitizeForFilename(data.artist || 'Unknown Artist'),
    title: sanitizeForFilename(data.title || 'Unknown Title'),
    album: sanitizeForFilename(data.album || 'Unknown Album'),
    albumArtist: sanitizeForFilename(data.albumArtist || 'Unknown Artist'),
    albumTitle: sanitizeForFilename(data.albumTitle || 'Unknown Album'),
    year: sanitizeForFilename(String(data.year || 'Unknown')),
});

export const formatTemplate = (template: string, data: TemplateData): string =>
    replaceTokens(template, templateTokens(data));

export const formatPathTemplate = (template: string, data: TemplateData): string =>
    replaceTokens(template, templateTokens(data))
        .replace(/\\/g, '/')
        .split('/')
        .map((part) => part.trim())
        .filter((part) => part !== '' && part !== '.' && part !== '..')
        .join('/');
