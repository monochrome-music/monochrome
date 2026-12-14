import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { detectLanguage, isRtl, LANGUAGE_CODES, type LanguageCode } from './languages';

type Bundle = Record<string, unknown>;

const english = import.meta.glob<Bundle>('./locales/en/*.json', { eager: true, import: 'default' });
const lazy = import.meta.glob<Bundle>(['./locales/*/*.json', '!./locales/en/*.json'], { import: 'default' });

const areaOf = (path: string) => path.slice(path.lastIndexOf('/') + 1, -'.json'.length);
const localeOf = (path: string) => path.split('/').at(-2) ?? '';

const assemble = (files: Record<string, Bundle>): Bundle =>
    Object.fromEntries(Object.entries(files).map(([path, data]) => [areaOf(path), data]));

const loaded = new Set<string>(['en']);

const load = async (code: LanguageCode): Promise<void> => {
    if (loaded.has(code)) return;
    const entries = Object.entries(lazy).filter(([path]) => localeOf(path) === code);
    const files = await Promise.all(entries.map(async ([path, read]) => [path, await read()] as const));
    i18n.addResourceBundle(code, 'translation', assemble(Object.fromEntries(files)), true, true);
    loaded.add(code);
};

export const resolveLanguage = (setting: string): LanguageCode =>
    (LANGUAGE_CODES as readonly string[]).includes(setting) ? (setting as LanguageCode) : detectLanguage();

const applyDocument = (code: LanguageCode) => {
    const root = document.documentElement;
    root.lang = code;
    root.dir = isRtl(code) ? 'rtl' : 'ltr';
};

export const setLanguage = async (setting: string): Promise<void> => {
    const code = resolveLanguage(setting);
    await load(code).catch(() => undefined);
    await i18n.changeLanguage(loaded.has(code) ? code : 'en');
    applyDocument(loaded.has(code) ? code : 'en');
};

export const initI18n = async (setting: string): Promise<void> => {
    await i18n.use(initReactI18next).init({
        resources: { en: { translation: assemble(english) } },
        lng: 'en',
        fallbackLng: 'en',
        supportedLngs: [...LANGUAGE_CODES],
        nonExplicitSupportedLngs: false,
        load: 'currentOnly',
        interpolation: { escapeValue: false },
        returnNull: false,
        react: { useSuspense: false },
    });
    await setLanguage(setting);
};

export const currentLanguage = (): string => i18n.resolvedLanguage ?? i18n.language ?? 'en';

export { i18n };
