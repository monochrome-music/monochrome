import { containsAsianText } from './script';

const CDN = 'https://cdn.jsdelivr.net/npm';
const KUROSHIRO_URL = `${CDN}/kuroshiro@1.2.0/dist/kuroshiro.min.js`;
const ANALYZER_URL = `${CDN}/kuroshiro-analyzer-kuromoji@1.1.0/dist/kuroshiro-analyzer-kuromoji.min.js`;
const DICT_URL = `${CDN}/kuromoji@0.1.2/dict/`;

interface Kuroshiro {
    init(analyzer: unknown): Promise<void>;
    convert(text: string, options: { to: 'romaji'; mode: 'spaced'; romajiSystem: 'hepburn' }): Promise<string>;
}

type Ctor<T, A extends unknown[]> = new (...args: A) => T;
type Exported<T, A extends unknown[] = []> = Ctor<T, A> | { default: Ctor<T, A> };

declare global {
    interface Window {
        Kuroshiro?: Exported<Kuroshiro>;
        KuromojiAnalyzer?: Exported<unknown, [{ dictPath: string }]>;
    }
}

const converted = new Map<string, string>();
let instance: Promise<Kuroshiro | null> | null = null;

const loadScript = (src: string): Promise<void> =>
    new Promise((resolve, reject) => {
        if (document.querySelector(`script[src="${src}"]`)) return resolve();
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
        document.head.appendChild(script);
    });

const redirectDictionaryRequests = (): void => {
    const proto = XMLHttpRequest.prototype as XMLHttpRequest & { monoDictPatched?: boolean };
    if (proto.monoDictPatched) return;
    proto.monoDictPatched = true;
    const open = proto.open as (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) => void;
    proto.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
        const href = url.toString();
        const target = href.includes('/dict/') && href.includes('.dat.gz') ? DICT_URL + href.split('/').pop() : url;
        open.call(this, method, target, ...rest);
    } as typeof proto.open;
};

const unwrap = <T, A extends unknown[]>(value: Exported<T, A>): Ctor<T, A> =>
    'default' in value ? value.default : value;

const createKuroshiro = async (): Promise<Kuroshiro | null> => {
    try {
        redirectDictionaryRequests();
        if (!window.Kuroshiro) await loadScript(KUROSHIRO_URL);
        if (!window.KuromojiAnalyzer) await loadScript(ANALYZER_URL);
        if (!window.Kuroshiro || !window.KuromojiAnalyzer) return null;
        const KuroshiroCtor = unwrap(window.Kuroshiro);
        const Analyzer = unwrap(window.KuromojiAnalyzer);
        const kuroshiro = new KuroshiroCtor();
        await kuroshiro.init(new Analyzer({ dictPath: '/dict/' }));
        return kuroshiro;
    } catch {
        instance = null;
        return null;
    }
};

export const toRomaji = async (text: string): Promise<string> => {
    const cached = converted.get(text);
    if (cached !== undefined) return cached;
    if (!containsAsianText(text)) return text;
    instance ??= createKuroshiro();
    const kuroshiro = await instance;
    if (!kuroshiro) return text;
    try {
        const result = await kuroshiro.convert(text, { to: 'romaji', mode: 'spaced', romajiSystem: 'hepburn' });
        converted.set(text, result);
        return result;
    } catch {
        return text;
    }
};
