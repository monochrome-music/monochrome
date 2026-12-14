export const LANGUAGES = [
    { code: 'en', name: 'English', english: 'English' },
    { code: 'es', name: 'Español', english: 'Spanish' },
    { code: 'pt-BR', name: 'Português (Brasil)', english: 'Portuguese' },
    { code: 'fr', name: 'Français', english: 'French' },
    { code: 'de', name: 'Deutsch', english: 'German' },
    { code: 'it', name: 'Italiano', english: 'Italian' },
    { code: 'nl', name: 'Nederlands', english: 'Dutch' },
    { code: 'pl', name: 'Polski', english: 'Polish' },
    { code: 'ro', name: 'Română', english: 'Romanian' },
    { code: 'lv', name: 'Latviešu', english: 'Latvian' },
    { code: 'tr', name: 'Türkçe', english: 'Turkish' },
    { code: 'ru', name: 'Русский', english: 'Russian' },
    { code: 'uk', name: 'Українська', english: 'Ukrainian' },
    { code: 'ar', name: 'العربية', english: 'Arabic', rtl: true },
    { code: 'he', name: 'עברית', english: 'Hebrew', rtl: true },
    { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
    { code: 'id', name: 'Bahasa Indonesia', english: 'Indonesian' },
    { code: 'vi', name: 'Tiếng Việt', english: 'Vietnamese' },
    { code: 'ja', name: '日本語', english: 'Japanese' },
    { code: 'ko', name: '한국어', english: 'Korean' },
    { code: 'zh-Hans', name: '简体中文', english: 'Chinese (Simplified)' },
    { code: 'zh-Hant', name: '繁體中文', english: 'Chinese (Traditional)' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as readonly LanguageCode[];

const ALIASES: Record<string, LanguageCode> = { iw: 'he', in: 'id', pt: 'pt-BR' };

export const matchLanguage = (tag: string | undefined | null): LanguageCode | null => {
    if (!tag) return null;
    const lower = tag.toLowerCase().replace(/_/g, '-');
    const primary = lower.split('-')[0] ?? '';
    if (primary === 'zh') return /-(hant|tw|hk|mo)\b/.test(lower) ? 'zh-Hant' : 'zh-Hans';
    return (
        LANGUAGE_CODES.find((code) => code.toLowerCase() === lower) ??
        ALIASES[primary] ??
        LANGUAGE_CODES.find((code) => code.toLowerCase() === primary) ??
        null
    );
};

export const detectLanguage = (): LanguageCode => {
    const tags = typeof navigator === 'undefined' ? [] : [...(navigator.languages ?? []), navigator.language];
    for (const tag of tags) {
        const hit = matchLanguage(tag);
        if (hit) return hit;
    }
    return 'en';
};

export const isRtl = (code: string): boolean => LANGUAGES.some((l) => l.code === code && 'rtl' in l && l.rtl);
