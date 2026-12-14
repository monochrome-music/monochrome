import type { FontConfig, UploadedFont } from '@/engine/storage/settings-schema';
import type { MessageKey } from '@/i18n/keys';

export type FontSource = FontConfig['type'];

export const FONT_SOURCES: { value: FontSource; label: MessageKey }[] = [
    { value: 'preset', label: 'settings.appearance.font.sources.preset' },
    { value: 'google', label: 'settings.appearance.font.sources.google' },
    { value: 'url', label: 'settings.appearance.font.sources.url' },
    { value: 'uploaded', label: 'settings.appearance.font.sources.upload' },
];

const SYSTEM_STACK =
    "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue'";

export const FONT_PRESETS: { value: string; label: string; labelKey?: MessageKey }[] = [
    { value: 'Inter', label: 'Inter', labelKey: 'settings.appearance.font.presets.interDefault' },
    { value: 'Apple Music', label: 'Apple Music' },
    { value: 'IBM Plex Mono', label: 'IBM Plex Mono' },
    { value: 'Roboto', label: 'Roboto' },
    { value: 'Open Sans', label: 'Open Sans' },
    { value: 'Lato', label: 'Lato' },
    { value: 'Montserrat', label: 'Montserrat' },
    { value: 'Poppins', label: 'Poppins' },
    { value: SYSTEM_STACK, label: 'System UI', labelKey: 'settings.appearance.font.presets.systemUi' },
    { value: 'monospace', label: 'Monospace', labelKey: 'settings.appearance.font.presets.monospace' },
];

const FORMATS: Record<string, string> = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' };

interface ResolvedFont {
    family: string;
    stylesheet: string | null;
    face: string | null;
}

const withFallback = (family: string) => `'${family}', var(--font-sans)`;

const presetFamily = (family: string): string => {
    if (family === 'monospace') return 'monospace';
    if (family === SYSTEM_STACK) return `${SYSTEM_STACK}, var(--font-sans)`;
    return withFallback(family === 'Apple Music' ? 'SF Pro Display' : family);
};

const fontFormat = (name: string): string => FORMATS[name.split('.').pop()?.toLowerCase() ?? ''] ?? 'woff2';

const fontFace = (family: string, src: string, format: string) =>
    `@font-face { font-family: '${family}'; src: url('${src}') format('${format}'); font-weight: 100 900; font-style: normal; font-display: swap; }`;

const googleFontUrl = (family: string): string =>
    `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@100;200;300;400;500;600;700;800;900&display=swap`;

export const googleFontFamily = (input: string): string => {
    const match =
        input.match(/fonts\.google\.com\/specimen\/([^/?#]+)/) ??
        input.match(/fonts\.googleapis\.com\/css2?\?family=([^&:]+)/);
    const name = match?.[1] ? decodeURIComponent(match[1]).replace(/\+/g, ' ') : input;
    return name.replace(/[^a-zA-Z0-9\s\-_,.]/g, '').trim();
};

export const resolveFont = (config: FontConfig, uploaded: Record<string, UploadedFont>): ResolvedFont => {
    switch (config.type) {
        case 'preset':
            return { family: presetFamily(config.family), stylesheet: null, face: null };
        case 'google':
            return { family: withFallback(config.family), stylesheet: googleFontUrl(config.family), face: null };
        case 'url':
            return {
                family: withFallback(config.family),
                stylesheet: null,
                face: fontFace(config.family, config.url, fontFormat(config.url)),
            };
        case 'uploaded': {
            const font = uploaded[config.fontId];
            return {
                family: withFallback(config.family),
                stylesheet: null,
                face: font ? fontFace(config.family, font.base64, font.format) : null,
            };
        }
    }
};

export const readFontFile = (file: File): Promise<UploadedFont> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
            resolve({
                name: file.name.replace(/\.[^/.]+$/, ''),
                base64: String(reader.result),
                format: fontFormat(file.name),
                size: file.size,
                uploadedAt: Date.now(),
            });
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
