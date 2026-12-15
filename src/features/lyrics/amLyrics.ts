import { clampLyricsScale, LYRICS_SETTINGS, toRomaji } from '@/engine/lyrics';
import { getSetting, subscribeSetting } from '@/engine/storage/settings';
import type { Track } from '@/engine/types';
import { getTrackArtists, getTrackTitle } from '@/lib/track';

export interface AmLyricsElement extends HTMLElement {
    currentTime: number;
    showRomanization: boolean;
    showTranslation: boolean;
    toggleRomanization(): unknown;
    toggleTranslation(): unknown;
    lyrics?: readonly unknown[];
    isLoading: boolean;
}

let loader: Promise<unknown> | null = null;

export const loadAmLyrics = (): Promise<unknown> =>
    (loader ??= import('@uimaxbai/am-lyrics/am-lyrics.js').then(() => customElements.whenDefined('am-lyrics')));

const HIDE_HEADER = '.lyrics-header { display: none !important; }';

const LARGE = `
.lyrics-container { scrollbar-width: none !important; }
.lyrics-container::-webkit-scrollbar { display: none !important; }
.lyrics-line {
    transform-origin: left center;
    transition:
        opacity 0.42s ease,
        transform 0.55s cubic-bezier(0.22, 1, 0.36, 1) var(--lyrics-line-delay, 0ms),
        filter 0.48s cubic-bezier(0.22, 1, 0.36, 1) !important;
}
.lyrics-line:not(.active):not(.pre-active) { opacity: 0.44; }
.lyrics-line-container {
    transition:
        transform 0.72s cubic-bezier(0.22, 1, 0.36, 1),
        background-color 0.3s ease,
        color 0.3s ease !important;
}
.lyrics-line.active .lyrics-line-container { transform: scale(1.015); }
`;

const SCALE = `
.lyrics-container { --lyplus-font-size-base: calc(34px * var(--mono-lyrics-scale, 1)) !important; }
@container (max-width: 519px) {
    .lyrics-container { --lyplus-font-size-base: calc(28px * var(--mono-lyrics-scale, 1)) !important; }
}
@container (min-width: 900px) {
    .lyrics-container { --lyplus-font-size-base: calc(48px * var(--mono-lyrics-scale, 1)) !important; }
}
`;

const applyScale = (element: HTMLElement, scale: number) =>
    element.style.setProperty('--mono-lyrics-scale', String(clampLyricsScale(scale)));

const KANA = /[぀-ヿ]/;
const JAPANESE = /[぀-ヿ㐀-䶿一-鿿]/;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TIME']);
const SKIP_CLASS = /timestamp|(?:^|\s)(?:progress|time)(?:\s|$)/;
const TOGGLES = [
    [LYRICS_SETTINGS.romanize, 'showRomanization', 'toggleRomanization'],
    [LYRICS_SETTINGS.translate, 'showTranslation', 'toggleTranslation'],
] as const;

export const withShadowRoot = (element: HTMLElement, run: (root: ShadowRoot) => void): (() => void) => {
    let frame = 0;
    let tries = 0;
    const attempt = () => {
        if (element.shadowRoot) return run(element.shadowRoot);
        if (++tries < 60) frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
};

const injectStyle = (root: ShadowRoot, css: string) => {
    const style = document.createElement('style');
    style.textContent = css;
    root.appendChild(style);
};

const romanizeTree = async (root: Node) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
        const parent = node.parentElement;
        const text = node.textContent ?? '';
        if (!parent || SKIP_TAGS.has(parent.tagName) || SKIP_CLASS.test(parent.className)) continue;
        if (!JAPANESE.test(text)) continue;
        const romaji = await toRomaji(text);
        if (romaji !== text) node.textContent = romaji;
    }
};

const observeRomaji = (root: ShadowRoot): (() => void) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(() => void romanizeTree(root), 100);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    schedule();
    return () => {
        observer.disconnect();
        clearTimeout(timer);
    };
};

const syncToggles = (element: AmLyricsElement): boolean => {
    if (!element.lyrics?.length || element.isLoading) return false;
    for (const [setting, shown, toggle] of TOGGLES) {
        if (getSetting(setting) !== element[shown]) void element[toggle]();
    }
    return true;
};

const keepTogglesInSync = (element: AmLyricsElement): (() => void) => {
    let tries = 0;
    const timer = setInterval(() => {
        if (syncToggles(element) || ++tries > 60) clearInterval(timer);
    }, 250);
    const offs = TOGGLES.map(([setting]) => subscribeSetting(setting, () => syncToggles(element)));
    return () => {
        clearInterval(timer);
        offs.forEach((off) => off());
    };
};

interface AmLyricsOptions {
    large: boolean;
    noBlur: boolean;
    romaji: boolean;
}

export function createAmLyrics(track: Track, { large, noBlur, romaji }: AmLyricsOptions) {
    const element = document.createElement('am-lyrics') as AmLyricsElement;
    const title = getTrackTitle(track);
    const artist = getTrackArtists(track);
    element.setAttribute('song-title', title);
    element.setAttribute('song-artist', artist);
    element.setAttribute('query', `${title} ${artist}`.trim());
    if (track.album?.title) element.setAttribute('song-album', track.album.title);
    if (track.duration) element.setAttribute('song-duration', String(Math.round(track.duration * 1000)));
    if (track.isrc) element.setAttribute('isrc', track.isrc);
    if (KANA.test(`${title} ${artist}`)) element.setAttribute('lang', 'ja');
    element.setAttribute('highlight-color', '#fff');
    element.setAttribute('hover-background-color', 'color-mix(in srgb, var(--color-primary) 16%, transparent)');
    element.toggleAttribute('autoscroll', true);
    element.toggleAttribute('interpolate', true);
    element.toggleAttribute('no-blur', noBlur);

    applyScale(element, getSetting(LYRICS_SETTINGS.scale));
    const cleanups: (() => void)[] = [
        keepTogglesInSync(element),
        subscribeSetting(LYRICS_SETTINGS.scale, (scale) => applyScale(element, scale)),
    ];
    cleanups.push(
        withShadowRoot(element, (root) => {
            injectStyle(root, SCALE + (large ? HIDE_HEADER + LARGE : HIDE_HEADER));
            if (romaji) cleanups.push(observeRomaji(root));
        })
    );
    return { element, dispose: () => cleanups.forEach((cleanup) => cleanup()) };
}
