import { clampLyricsScale, LYRICS_SETTINGS, toRomaji } from '@/engine/lyrics';
import { getSetting, subscribeSetting } from '@/engine/storage/settings';
import type { Track } from '@/engine/types';
import { getTrackArtists, getTrackTitle } from '@/lib/track';
import { applyProviderPrefs, hasCustomProviders } from '@/engine/lyrics/providers';
import { fetchLyricSources, trackLookup, type LyricsLookup, type WireSource } from '@/engine/lyrics/remote';

export interface AmLyricsElement extends HTMLElement {
    currentTime: number;
    showRomanization: boolean;
    showTranslation: boolean;
    toggleRomanization(): unknown;
    toggleTranslation(): unknown;
    lyrics?: readonly unknown[];
    isLoading: boolean;
    lyricsSource: string | null;
    availableSources?: readonly unknown[];
    hasFetchedAllProviders: boolean;
    isFetchingAlternatives: boolean;
    sourceSwitchPending: boolean;
    switchSource(): Promise<void>;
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
.lyrics-line:not(.active):not(.pre-active):not(.bg-expanded) { opacity: 0.44; }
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

type Lines = unknown[];

interface SourceResult {
    lines: Lines;
    source: string;
    originalTTML?: string;
    byModel?: boolean;
    isrc?: string;
    songwriters?: string;
    [key: string]: unknown;
}

interface TimedLine {
    timestamp: number;
    endtime: number;
    isWordSynced?: boolean;
    text?: { endtime: number }[];
    backgroundText?: { endtime: number }[];
}

interface AmLyricsStatics {
    parseTTML(ttml: string): { lines: Lines; songwriters?: string } | null;
    parseLrcRedJson(song: unknown): Lines;
    convertKPoeLyrics(payload: unknown): Lines | null;
    parseLrcSubtitles(lrc: string): Lines;
    getSourceKey?(label: string): string;
    prototype: {
        fetchLyrics(): Promise<void>;
        discoverAlternativeSources(): Promise<void>;
        findActiveLineIndices?(time: number): number[];
        computeLineHighlightEndTime?(index: number): number;
        getEffectiveLineEndTime?(index: number): number;
        _onTimeChanged?(oldTime: number, newTime: number, isSeek?: boolean): void;
        isWithinFinishTail?(index: number, primaryIndex: number, time: number): boolean;
    };
}

interface AmLyricsInternals {
    isConnected: boolean;
    noAutoAlternates: boolean;
    availableSources: SourceResult[];
    fetchAbortController?: AbortController;
    hasFetchedAllProviders: boolean;
    hasFetchedSpicyLyrics: boolean;
    isFetchingAlternatives: boolean;
    sourceSwitchPending: boolean;
    isLoading: boolean;
    lyrics?: Lines;
    lyricsSource: string | null;
    currentSourceIndex: number;
    selectedSourceKey: string | null;
    sourceUpgrade: boolean;
    clockAdvancing: boolean;
    lastHostTime?: number;
    programmaticScrollUntil: number;
    heldPlaybackAnimations: Set<unknown>;
    cancelPlaybackTick(): void;
    publishAvailableSources(sources: SourceResult[], signal?: AbortSignal): Promise<boolean>;
    autoProcessLyrics(): Promise<void>;
    _updateFooter(): void;
}

const plainLines = (text: string): Lines =>
    text
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => ({
            text: [{ text: line, part: false, timestamp: 0, endtime: 0 }],
            background: false,
            backgroundText: [],
            oppositeTurn: false,
            timestamp: 0,
            endtime: 0,
            isWordSynced: false,
        }));

const toSource = (Am: AmLyricsStatics, wire: WireSource): SourceResult | null => {
    let lines: Lines | null = null;
    let originalTTML: string | undefined;
    let songwriters: string | undefined;
    const body = wire.body;
    if (wire.kind === 'ttml' && typeof body === 'string') {
        const parsed = Am.parseTTML(body);
        lines = parsed?.lines ?? null;
        songwriters = parsed?.songwriters;
        originalTTML = body;
    } else if (wire.kind === 'lrcred') lines = Am.parseLrcRedJson(body);
    else if (wire.kind === 'kpoe') lines = Am.convertKPoeLyrics(body);
    else if (wire.kind === 'lrc' && typeof body === 'string') lines = Am.parseLrcSubtitles(body);
    else if (wire.kind === 'plain' && typeof body === 'string') lines = plainLines(body);
    if (!lines?.length) return null;
    return {
        songwriters,
        ...wire.extra,
        lines,
        source: wire.source,
        originalTTML,
        byModel: wire.byModel,
        isrc: wire.isrc,
    };
};

const resetForFetch = (el: AmLyricsInternals): AbortController => {
    el.cancelPlaybackTick();
    el.clockAdvancing = false;
    el.lastHostTime = undefined;
    el.programmaticScrollUntil = 0;
    el.heldPlaybackAnimations.clear();
    el.fetchAbortController?.abort();
    const controller = new AbortController();
    el.fetchAbortController = controller;
    el.isLoading = true;
    el.sourceUpgrade = false;
    el.lyrics = undefined;
    el.lyricsSource = null;
    el.availableSources = [];
    el.currentSourceIndex = 0;
    el.isFetchingAlternatives = false;
    el.sourceSwitchPending = false;
    el.selectedSourceKey = null;
    el.hasFetchedAllProviders = false;
    el.hasFetchedSpicyLyrics = true;
    el._updateFooter();
    return controller;
};

const routeThroughBackend = (element: AmLyricsElement, lookup: LyricsLookup) => {
    const Am = customElements.get('am-lyrics') as unknown as AmLyricsStatics | undefined;
    if (!Am?.prototype?.fetchLyrics || typeof Am.convertKPoeLyrics !== 'function') return;
    const original = Am.prototype;
    const custom = hasCustomProviders();
    const convert = (sources: WireSource[]) =>
        applyProviderPrefs(sources)
            .map((wire) => toSource(Am, wire))
            .filter((s): s is SourceResult => s !== null);

    Object.assign(element, {
        async fetchLyrics(this: AmLyricsInternals) {
            const controller = resetForFetch(this);
            let data;
            try {
                data = await fetchLyricSources(lookup, custom, controller.signal);
            } catch {
                return;
            }
            if (controller.signal.aborted) return;
            if (!data && !custom) return original.fetchLyrics.call(this);
            try {
                const sources = convert(data?.sources ?? []);
                this.hasFetchedAllProviders = custom || !data || data.complete || sources.length === 0;
                if (custom && sources[0]) this.selectedSourceKey = Am.getSourceKey?.(sources[0].source) ?? null;
                const published =
                    sources.length > 0 && (await this.publishAvailableSources(sources, controller.signal));
                if (controller.signal.aborted) return;
                if (published && !this.noAutoAlternates) await this.autoProcessLyrics();
                if (!published) {
                    this.lyrics = undefined;
                    this.lyricsSource = null;
                }
            } finally {
                if (!controller.signal.aborted) {
                    this.isLoading = false;
                    this.isFetchingAlternatives = false;
                    this.sourceSwitchPending = false;
                    this._updateFooter();
                }
            }
        },
        async discoverAlternativeSources(this: AmLyricsInternals) {
            const controller = this.fetchAbortController;
            const current = () =>
                this.isConnected && controller === this.fetchAbortController && !controller?.signal.aborted;
            this.isFetchingAlternatives = true;
            this._updateFooter();
            let data;
            try {
                data = await fetchLyricSources(lookup, true, controller?.signal);
            } catch {
                data = null;
            }
            if (!current()) return;
            if (!data && !custom) {
                this.isFetchingAlternatives = false;
                return original.discoverAlternativeSources.call(this);
            }
            const sources = convert(data?.sources ?? []);
            if (sources.length)
                await this.publishAvailableSources([...this.availableSources, ...sources], controller?.signal);
            if (current()) {
                this.hasFetchedAllProviders = true;
                this.isFetchingAlternatives = false;
                this.sourceSwitchPending = false;
                this._updateFooter();
            }
        },
    });
};

const SUNG_LOOKBACK = 8;

const keepSungLinesLit = (element: AmLyricsElement) => {
    const Am = customElements.get('am-lyrics') as unknown as AmLyricsStatics | undefined;
    const highlightEnd = Am?.prototype?.computeLineHighlightEndTime;
    const finishTail = Am?.prototype?.isWithinFinishTail;
    const activeLines = Am?.prototype?.findActiveLineIndices;
    const effectiveEnd = Am?.prototype?.getEffectiveLineEndTime;
    const timeChanged = Am?.prototype?._onTimeChanged;
    if (!highlightEnd || !finishTail || !activeLines || !effectiveEnd || !timeChanged) return;
    let highlighting = false;
    const sungEnd = (index: number): number => {
        const line = element.lyrics?.[index] as TimedLine | undefined;
        if (!line || line.isWordSynced === false) return 0;
        return Math.max(0, ...[...(line.text ?? []), ...(line.backgroundText ?? [])].map((part) => part.endtime));
    };
    const isSung = (index: number, time: number): boolean => {
        const line = element.lyrics?.[index] as TimedLine | undefined;
        return !!line && time >= line.timestamp && time < sungEnd(index);
    };
    Object.assign(element, {
        findActiveLineIndices(this: AmLyricsElement, time: number): number[] {
            const active = activeLines.call(this, time);
            const first = active[0];
            if (first === undefined) return active;
            const earlier = [];
            for (let i = Math.max(0, first - SUNG_LOOKBACK); i < first; i++) if (isSung(i, time)) earlier.push(i);
            return earlier.length ? [...earlier, ...active] : active;
        },
        computeLineHighlightEndTime(this: AmLyricsElement, index: number): number {
            return Math.max(highlightEnd.call(this, index), sungEnd(index));
        },
        isWithinFinishTail(this: AmLyricsElement, index: number, primaryIndex: number, time: number): boolean {
            return finishTail.call(this, index, primaryIndex, time) || (index < primaryIndex && isSung(index, time));
        },
        getEffectiveLineEndTime(this: AmLyricsElement, index: number): number {
            const end = effectiveEnd.call(this, index);
            return highlighting ? Math.max(end, sungEnd(index)) : end;
        },
        _onTimeChanged(this: AmLyricsElement, ...args: [number, number, boolean?]): void {
            highlighting = true;
            try {
                timeChanged.apply(this, args);
            } finally {
                highlighting = false;
            }
        },
        syncBackgroundCarries: () => false,
    });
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
    const lookup = trackLookup(track);
    if (lookup) routeThroughBackend(element, lookup);
    keepSungLinesLit(element);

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
