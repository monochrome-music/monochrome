import { withPlaybackSession } from '@/engine/api/session';
import { enqueue, flushOps, invoke, op } from './bridge';

export interface DeckEvent {
    type: string;
    gen?: number;
    duration?: number | null;
    code?: number;
    message?: string;
    status?: number;
}

export interface DeckPosition {
    deck: number;
    gen: number;
    t: number;
    playing: boolean;
    buffered?: number;
    eof?: boolean;
}

export interface ShimHooks {
    onPlay(deck: number): void;
    onChange(): void;
}

interface Waiter {
    resolve(): void;
    reject(error: unknown): void;
}

interface DeckState {
    el: HTMLMediaElement;
    deck: number;
    names: string[];
    web: boolean;
    triedWeb: boolean;
    src: string;
    attrSrc: string | null;
    loadedSrc: string;
    attached: boolean;
    token: number;
    gen: number | null;
    phase: 'idle' | 'fetching' | 'sent';
    paused: boolean;
    ended: boolean;
    readyState: number;
    networkState: number;
    error: MediaError | null;
    duration: number;
    t: number;
    tAt: number;
    nativePlaying: boolean;
    advancing: boolean;
    lastNativeT: number | null;
    rate: number;
    defaultRate: number;
    volume: number;
    muted: boolean;
    preservesPitch: boolean;
    preload: string;
    loop: boolean;
    seeking: boolean;
    seekTarget: number | null;
    seekTok: number;
    seekTimer: ReturnType<typeof setTimeout> | undefined;
    seekGuard: number;
    awaitSeek: number;
    bufStart: number;
    bufferedEnd: number;
    eof: boolean;
    startAt: number;
    deferred: boolean;
    waiters: Waiter[];
    playingSent: boolean;
    loadedData: boolean;
    meta: DeckEvent | null;
}

const STATES = new WeakMap<HTMLMediaElement, DeckState>();
const DECKS: (DeckState | undefined)[] = [];
const GENS = new Map<number, DeckState>();
const EARLY = new Map<number, DeckEvent[]>();
const NET_FAILS_BEFORE_WEB = 2;

let hooks: ShimHooks = { onPlay: () => undefined, onChange: () => undefined };
let netFails = 0;
let preferWeb = false;

export const setShimHooks = (next: ShimHooks): void => {
    hooks = next;
};

export const prefersWeb = (): boolean => preferWeb;

export const setPreferWeb = (value: boolean): void => {
    preferWeb = value;
    if (!value) netFails = 0;
};

const mediaProto = (): HTMLMediaElement => HTMLMediaElement.prototype;
const elementProto = (): Element => Element.prototype;

const protoDescriptor = (name: string): PropertyDescriptor | null => {
    let proto: object | null = mediaProto();
    while (proto) {
        const descriptor = Object.getOwnPropertyDescriptor(proto, name);
        if (descriptor) return descriptor;
        proto = Object.getPrototypeOf(proto) as object | null;
    }
    return null;
};

const realGet = (el: HTMLMediaElement, name: string): unknown => protoDescriptor(name)?.get?.call(el);

const realSet = (el: HTMLMediaElement, name: string, value: unknown): void => {
    protoDescriptor(name)?.set?.call(el, value);
};

const realReset = (el: HTMLMediaElement): void => {
    try {
        mediaProto().pause.call(el);
        elementProto().removeAttribute.call(el, 'src');
        mediaProto().load.call(el);
    } catch {
        return;
    }
};

const makeError = (code: number, message: string): MediaError =>
    ({
        code,
        message,
        MEDIA_ERR_ABORTED: 1,
        MEDIA_ERR_NETWORK: 2,
        MEDIA_ERR_DECODE: 3,
        MEDIA_ERR_SRC_NOT_SUPPORTED: 4,
    }) as MediaError;

const ranges = (list: [number, number][]): TimeRanges => {
    const pick = (index: number, side: 0 | 1) => {
        const range = list[index];
        if (!range) throw new DOMException('Index out of range', 'IndexSizeError');
        return range[side];
    };
    return { length: list.length, start: (index: number) => pick(index, 0), end: (index: number) => pick(index, 1) };
};

const absUrl = (src: string): string => {
    try {
        return new URL(src, document.baseURI).href;
    } catch {
        return src;
    }
};

const localPath = (src: string): string | null => {
    const match = /^(?:asset:\/\/localhost|https?:\/\/asset\.localhost)\/(.+)$/.exec(src);
    if (!match?.[1]) return null;
    try {
        return decodeURIComponent(match[1].split(/[?#]/)[0] ?? '');
    } catch {
        return null;
    }
};

const isHttp = (src: string): boolean => {
    try {
        const { protocol } = new URL(src, document.baseURI);
        return protocol === 'http:' || protocol === 'https:';
    } catch {
        return false;
    }
};

const fetchBytes = async (url: string): Promise<{ bytes: Uint8Array; type: string }> => {
    const response = await fetch(url);
    if (!response.ok && response.status !== 0) throw new Error(`HTTP ${response.status}`);
    return { bytes: new Uint8Array(await response.arrayBuffer()), type: response.headers.get('content-type') || '' };
};

const fire = (S: DeckState, type: string): void => {
    S.el.dispatchEvent(new Event(type));
};

const abortWaiters = (S: DeckState, name = 'AbortError', message = 'The play() request was interrupted.'): void => {
    const waiters = S.waiters;
    S.waiters = [];
    for (const waiter of waiters) waiter.reject(new DOMException(message, name));
};

const resolveWaiters = (S: DeckState): void => {
    const waiters = S.waiters;
    S.waiters = [];
    for (const waiter of waiters) waiter.resolve();
};

const nowTime = (S: DeckState): number => {
    if (S.seekTarget !== null) return S.seekTarget;
    let t = S.t;
    if (S.nativePlaying && S.advancing && !S.paused && S.readyState >= 3) {
        t += Math.min(0.3, (performance.now() - S.tAt) / 1000) * S.rate;
    }
    if (Number.isFinite(S.duration)) t = Math.min(t, S.duration);
    return Math.max(0, t);
};

const freeze = (S: DeckState): void => {
    S.t = nowTime(S);
    S.tAt = performance.now();
    S.advancing = false;
};

const deckOpts = (S: DeckState) => ({
    volume: S.volume,
    rate: S.rate,
    preservesPitch: S.preservesPitch,
    muted: S.muted,
});

const bindGen = (S: DeckState, token: number, gen: number): void => {
    if (token !== S.token) return;
    if (S.gen !== null) GENS.delete(S.gen);
    S.gen = gen;
    GENS.set(gen, S);
    const early = EARLY.get(gen);
    if (!early) return;
    EARLY.delete(gen);
    for (const event of early) handleDeckEvent(S, event);
};

const routeWeb = (S: DeckState, why: unknown): boolean => {
    if (S.triedWeb) return false;
    S.triedWeb = true;
    console.warn('[native-audio] falling back to web playback:', why);
    enterWeb(S);
    return true;
};

const noteNetFail = (): void => {
    netFails += 1;
    if (netFails < NET_FAILS_BEFORE_WEB || preferWeb) return;
    preferWeb = true;
    console.warn('[native-audio] native engine cannot reach streams, using web playback for this session');
    hooks.onChange();
};

const loadFailed = (S: DeckState, token: number, error: unknown): void => {
    if (token !== S.token) return;
    if (routeWeb(S, error)) return;
    S.error = makeError(2, String(error instanceof Error ? error.message : error));
    S.networkState = 3;
    abortWaiters(S, 'NotSupportedError', 'Failed to load because no supported source was found.');
    fire(S, 'error');
};

const startNative = (S: DeckState, token: number): void => {
    if (preferWeb && routeWeb(S, 'session prefers web')) return;
    S.deferred = false;
    S.networkState = 2;
    S.attached = true;
    S.loadedSrc = S.src;
    const { deck, src } = S;
    const afterLoad = (gen: number): Promise<number> | number => {
        bindGen(S, token, gen);
        if (token !== S.token) return gen;
        const ops = [
            { cmd: 'set_deck', deck, opts: deckOpts(S) },
            ...(S.paused
                ? []
                : [
                      { cmd: 'main', deck },
                      { cmd: 'play', deck },
                  ]),
        ];
        return invoke('audio_batch', { ops })
            .catch(() => undefined)
            .then(() => gen);
    };
    const local = localPath(src);
    if (local || isHttp(src)) {
        flushOps();
        S.phase = 'sent';
        const url = local ? `file://${local}` : withPlaybackSession(absUrl(src));
        enqueue(() => invoke<number>('audio_load', { deck, url, start: S.startAt }).then(afterLoad)).catch(
            (error: unknown) => loadFailed(S, token, error)
        );
        return;
    }
    S.phase = 'fetching';
    fetchBytes(src)
        .then(({ bytes, type }) => {
            if (token !== S.token) return null;
            flushOps();
            S.phase = 'sent';
            return enqueue(() =>
                invoke<number>('audio_load_bytes', bytes, {
                    headers: { 'x-deck': String(deck), 'x-start': String(S.startAt || 0), 'x-type': type },
                }).then(afterLoad)
            );
        })
        .catch((error: unknown) => loadFailed(S, token, error));
};

const resetState = (S: DeckState): void => {
    S.gen = null;
    S.paused = true;
    S.readyState = 0;
    S.seeking = false;
    S.seekTarget = null;
    S.awaitSeek = 0;
    clearTimeout(S.seekTimer);
    S.t = 0;
    S.tAt = performance.now();
    S.advancing = false;
    S.lastNativeT = null;
    S.duration = NaN;
    S.ended = false;
    S.error = null;
    S.bufStart = 0;
    S.bufferedEnd = 0;
    S.eof = false;
    S.playingSent = false;
    S.nativePlaying = false;
    S.loadedData = false;
    S.startAt = 0;
    S.deferred = false;
    S.phase = 'idle';
    S.loadedSrc = '';
    S.meta = null;
};

const detach = (S: DeckState): void => {
    if (!S.attached) return;
    S.attached = false;
    void op({ cmd: 'unload', deck: S.deck });
};

const runLoad = (S: DeckState): void => {
    S.token += 1;
    const token = S.token;
    abortWaiters(S);
    const hadNetwork = S.networkState !== 0;
    S.triedWeb = false;
    if (S.web) exitWeb(S);
    if (S.gen !== null) GENS.delete(S.gen);
    resetState(S);
    if (hadNetwork) fire(S, 'emptied');
    if (!S.src) {
        S.networkState = 0;
        detach(S);
        return;
    }
    S.networkState = 2;
    if (S.attached) void op({ cmd: 'pause', deck: S.deck });
    queueMicrotask(() => {
        if (token !== S.token) return;
        fire(S, 'loadstart');
        if (token !== S.token) return;
        if (S.preload === 'none' && S.paused) {
            S.deferred = true;
            S.networkState = 1;
            return;
        }
        startNative(S, token);
    });
};

const enterWeb = (S: DeckState): void => {
    if (S.web) return;
    S.web = true;
    S.token += 1;
    if (S.gen !== null) GENS.delete(S.gen);
    S.gen = null;
    detach(S);
    const el = S.el;
    const waiters = S.waiters;
    S.waiters = [];
    try {
        realSet(el, 'volume', S.volume);
        realSet(el, 'muted', S.muted);
        realSet(el, 'playbackRate', S.rate);
        realSet(el, 'preservesPitch', S.preservesPitch);
        realSet(el, 'preload', 'auto');
        realSet(el, 'src', S.src);
        mediaProto().load.call(el);
        const start = S.startAt || S.t || 0;
        if (start > 0) {
            el.addEventListener(
                'loadedmetadata',
                () => {
                    try {
                        realSet(el, 'currentTime', start);
                    } catch {
                        return;
                    }
                },
                { once: true }
            );
        }
        if (S.paused) {
            for (const waiter of waiters) waiter.reject(new DOMException('interrupted', 'AbortError'));
        } else {
            mediaProto()
                .play.call(el)
                .then(
                    () => waiters.forEach((waiter) => waiter.resolve()),
                    (error: unknown) => waiters.forEach((waiter) => waiter.reject(error))
                );
        }
    } catch (error) {
        console.warn('[native-audio] web fallback failed:', error);
    }
    hooks.onChange();
};

const exitWeb = (S: DeckState): void => {
    if (!S.web) return;
    realReset(S.el);
    S.web = false;
    hooks.onChange();
};

const finishSeek = (S: DeckState, token: number): void => {
    if (token !== S.seekTok || S.seekTarget === null) return;
    const target = S.seekTarget;
    S.seekTarget = null;
    S.seeking = false;
    S.awaitSeek = 0;
    S.t = target;
    S.tAt = performance.now();
    S.seekGuard = performance.now() + 250;
    clearTimeout(S.seekTimer);
    fire(S, 'timeupdate');
    fire(S, 'seeked');
};

const doSeek = (S: DeckState, requested: number): void => {
    let time = Math.max(0, requested);
    if (Number.isFinite(S.duration)) time = Math.min(time, S.duration);
    S.ended = false;
    if (S.readyState === 0) {
        S.startAt = time;
        S.t = time;
        S.tAt = performance.now();
        if (S.phase === 'sent') void op({ cmd: 'seek', deck: S.deck, time });
        return;
    }
    const token = ++S.seekTok;
    S.advancing = false;
    S.lastNativeT = null;
    S.seekTarget = time;
    S.seeking = true;
    S.bufStart = time;
    S.bufferedEnd = time;
    S.eof = false;
    fire(S, 'seeking');
    clearTimeout(S.seekTimer);
    void op({ cmd: 'seek', deck: S.deck, time }).then(() => {
        if (token !== S.seekTok) return;
        if (S.paused) return finishSeek(S, token);
        S.awaitSeek = token;
        S.seekTimer = setTimeout(() => finishSeek(S, token), 3000);
    });
};

const handleDeckEvent = (S: DeckState, event: DeckEvent): void => {
    if (S.web || event.gen !== S.gen) return;
    switch (event.type) {
        case 'meta': {
            const first = !S.meta;
            const duration =
                event.duration === null || event.duration === undefined ? Infinity : Number(event.duration);
            const changed = duration !== S.duration;
            S.meta = event;
            S.duration = duration;
            if (S.readyState < 1) S.readyState = 1;
            if (first || changed) fire(S, 'durationchange');
            if (first) fire(S, 'loadedmetadata');
            break;
        }
        case 'canplay': {
            const first = S.readyState < 4;
            S.readyState = 4;
            S.networkState = 1;
            if (!S.loadedData) {
                S.loadedData = true;
                fire(S, 'loadeddata');
            }
            if (first) {
                fire(S, 'canplay');
                fire(S, 'canplaythrough');
            }
            if (!S.paused && !S.playingSent) {
                S.playingSent = true;
                fire(S, 'playing');
            }
            if (!S.paused) resolveWaiters(S);
            break;
        }
        case 'waiting': {
            freeze(S);
            S.nativePlaying = false;
            if (S.readyState > 2) S.readyState = 2;
            S.playingSent = false;
            if (!S.paused) fire(S, 'waiting');
            break;
        }
        case 'playing': {
            S.readyState = 4;
            S.nativePlaying = true;
            S.tAt = performance.now();
            if (S.awaitSeek) finishSeek(S, S.awaitSeek);
            if (!S.paused && !S.playingSent) {
                S.playingSent = true;
                fire(S, 'playing');
            }
            if (!S.paused) resolveWaiters(S);
            break;
        }
        case 'seeked': {
            if (S.awaitSeek) finishSeek(S, S.awaitSeek);
            break;
        }
        case 'ended': {
            if (S.loop) {
                S.t = 0;
                S.tAt = performance.now();
                void op({ cmd: 'seek', deck: S.deck, time: 0 });
                void op({ cmd: 'play', deck: S.deck });
                fire(S, 'timeupdate');
                break;
            }
            const token = S.token;
            S.ended = true;
            S.nativePlaying = false;
            if (Number.isFinite(S.duration)) S.t = S.duration;
            S.tAt = performance.now();
            fire(S, 'timeupdate');
            if (token !== S.token) break;
            if (!S.paused) {
                S.paused = true;
                S.playingSent = false;
                fire(S, 'pause');
                if (token !== S.token) break;
            }
            fire(S, 'ended');
            break;
        }
        case 'error': {
            const code = Number(event.code) || 3;
            const unreachable = code === 2 && !Number(event.status) && !S.nativePlaying && !S.loadedData;
            if (unreachable) noteNetFail();
            if ((code === 4 || unreachable) && routeWeb(S, event.message)) break;
            S.error = makeError(code, event.message ?? '');
            S.networkState = code === 4 ? 3 : 1;
            S.nativePlaying = false;
            abortWaiters(S, 'NotSupportedError', event.message || 'Media error');
            fire(S, 'error');
            break;
        }
    }
};

export const dispatchDeckEvent = (event: DeckEvent): void => {
    if (typeof event.gen !== 'number') return;
    const S = GENS.get(event.gen);
    if (S) return handleDeckEvent(S, event);
    const early = EARLY.get(event.gen) ?? [];
    early.push(event);
    EARLY.set(event.gen, early);
    if (EARLY.size > 16) {
        const oldest = EARLY.keys().next().value;
        if (oldest !== undefined) EARLY.delete(oldest);
    }
};

export const dispatchPositions = (decks: readonly DeckPosition[]): void => {
    const now = performance.now();
    for (const position of decks) {
        const S = DECKS[position.deck];
        if (!S || S.web || position.gen !== S.gen) continue;
        const previousEnd = S.bufferedEnd;
        S.bufferedEnd = position.eof && Number.isFinite(S.duration) ? S.duration : Number(position.buffered) || 0;
        S.eof = !!position.eof;
        const wasPlaying = S.nativePlaying;
        S.nativePlaying = !!position.playing;
        const t = Number(position.t) || 0;
        S.advancing = S.nativePlaying && S.lastNativeT !== null && t > S.lastNativeT + 1e-4;
        S.lastNativeT = t;
        if (S.seekTarget === null && !S.paused) {
            const guarded = now < S.seekGuard && Math.abs(t - S.t) > 0.5;
            if (!guarded) {
                const extrapolated = nowTime(S);
                const tiny = wasPlaying && S.nativePlaying && t < extrapolated && extrapolated - t < 0.05;
                if (!tiny) {
                    S.t = t;
                    S.tAt = now;
                }
            }
        }
        if (S.bufferedEnd > previousEnd + 0.5) fire(S, 'progress');
        if (!S.paused) fire(S, 'timeupdate');
    }
};

export const isNativeElement = (el: HTMLMediaElement): boolean => {
    const S = STATES.get(el);
    return !!S && !S.web;
};

export const isShimmed = (el: HTMLMediaElement): boolean => STATES.has(el);

export const nativizeElement = (el: HTMLMediaElement, deck: number): void => {
    if (STATES.has(el)) return;
    const volume = Number(realGet(el, 'volume'));
    const S: DeckState = {
        el,
        deck,
        names: [],
        web: false,
        triedWeb: false,
        src: '',
        attrSrc: null,
        loadedSrc: '',
        attached: false,
        token: 0,
        gen: null,
        phase: 'idle',
        paused: true,
        ended: false,
        readyState: 0,
        networkState: 0,
        error: null,
        duration: NaN,
        t: 0,
        tAt: performance.now(),
        nativePlaying: false,
        advancing: false,
        lastNativeT: null,
        rate: Number(realGet(el, 'playbackRate')) || 1,
        defaultRate: Number(realGet(el, 'defaultPlaybackRate')) || 1,
        volume: Number.isFinite(volume) ? volume : 1,
        muted: !!realGet(el, 'muted'),
        preservesPitch: realGet(el, 'preservesPitch') !== false,
        preload: String(realGet(el, 'preload') || 'auto'),
        loop: !!realGet(el, 'loop'),
        seeking: false,
        seekTarget: null,
        seekTok: 0,
        seekTimer: undefined,
        seekGuard: 0,
        awaitSeek: 0,
        bufStart: 0,
        bufferedEnd: 0,
        eof: false,
        startAt: 0,
        deferred: false,
        waiters: [],
        playingSent: false,
        loadedData: false,
        meta: null,
    };
    realReset(el);
    STATES.set(el, S);
    DECKS[deck] = S;

    const wrap = (name: string, get: () => unknown, set?: (value: unknown, web: boolean) => void) => {
        S.names.push(name);
        Object.defineProperty(el, name, {
            configurable: true,
            enumerable: true,
            get: () => (S.web ? realGet(el, name) : get()),
            set: (value: unknown) => {
                if (S.web && name !== 'src') {
                    realSet(el, name, value);
                    set?.(value, true);
                    return;
                }
                set?.(value, false);
            },
        });
    };

    const define = (name: string, value: (...args: never[]) => unknown) => {
        S.names.push(name);
        Object.defineProperty(el, name, { configurable: true, writable: true, enumerable: false, value });
    };

    const setSrc = (value: unknown) => {
        const raw = value === null || value === undefined ? '' : String(value);
        S.attrSrc = raw;
        S.src = raw ? absUrl(raw) : '';
        runLoad(S);
    };

    wrap('src', () => S.src, setSrc);
    wrap('currentSrc', () => S.loadedSrc);
    wrap(
        'currentTime',
        () => nowTime(S),
        (value, web) => {
            const time = Number(value);
            if (!Number.isFinite(time) || web || !S.src) return;
            doSeek(S, time);
        }
    );
    wrap('duration', () => S.duration);
    wrap('paused', () => S.paused);
    wrap('ended', () => S.ended);
    wrap('readyState', () => S.readyState);
    wrap('networkState', () => S.networkState);
    wrap('error', () => S.error);
    wrap('seeking', () => S.seeking);
    wrap('buffered', () => ranges(S.bufferedEnd > S.bufStart ? [[S.bufStart, S.bufferedEnd]] : []));
    wrap('seekable', () => ranges(Number.isFinite(S.duration) && S.duration > 0 ? [[0, S.duration]] : []));
    wrap('played', () => ranges([]));
    wrap(
        'volume',
        () => S.volume,
        (value, web) => {
            const next = Number(value);
            if (!(next >= 0 && next <= 1)) {
                throw new DOMException('The volume provided is outside the range [0, 1].', 'IndexSizeError');
            }
            if (S.volume === next) return;
            S.volume = next;
            if (web) return;
            void op({ cmd: 'set_deck', deck: S.deck, opts: { volume: next } });
            fire(S, 'volumechange');
        }
    );
    wrap(
        'muted',
        () => S.muted,
        (value, web) => {
            const next = !!value;
            if (S.muted === next) return;
            S.muted = next;
            if (web) return;
            void op({ cmd: 'set_deck', deck: S.deck, opts: { muted: next } });
            fire(S, 'volumechange');
        }
    );
    wrap(
        'playbackRate',
        () => S.rate,
        (value, web) => {
            const next = Number(value);
            if (!Number.isFinite(next)) throw new TypeError('playbackRate must be finite');
            if (S.rate === next) return;
            if (!web) freeze(S);
            S.rate = next;
            if (web) return;
            void op({ cmd: 'set_deck', deck: S.deck, opts: { rate: next } });
            fire(S, 'ratechange');
        }
    );
    wrap(
        'defaultPlaybackRate',
        () => S.defaultRate,
        (value) => {
            S.defaultRate = Number(value) || 1;
        }
    );
    wrap(
        'preservesPitch',
        () => S.preservesPitch,
        (value, web) => {
            const next = !!value;
            if (S.preservesPitch === next) return;
            S.preservesPitch = next;
            if (!web) void op({ cmd: 'set_deck', deck: S.deck, opts: { preservesPitch: next } });
        }
    );
    wrap(
        'preload',
        () => S.preload,
        (value) => {
            const next = String(value);
            S.preload = next === 'none' || next === 'metadata' ? next : 'auto';
            if (!S.web && S.deferred && S.preload !== 'none' && S.src) startNative(S, S.token);
        }
    );
    wrap(
        'loop',
        () => S.loop,
        (value) => {
            S.loop = !!value;
        }
    );

    define('play', () => {
        if (S.web) return mediaProto().play.call(el);
        if (!S.src || S.error?.code === 4) {
            return Promise.reject(new DOMException('The element has no supported sources.', 'NotSupportedError'));
        }
        if (S.error) S.error = null;
        if (S.ended && !S.loop) {
            S.ended = false;
            doSeek(S, 0);
        }
        const played = new Promise<void>((resolve, reject) => S.waiters.push({ resolve, reject }));
        if (S.paused) {
            S.paused = false;
            S.tAt = performance.now();
            hooks.onPlay(S.deck);
            fire(S, 'play');
            if (S.paused) return played;
            if (S.deferred) startNative(S, S.token);
            if (S.attached) void op({ cmd: 'play', deck: S.deck });
            if (S.readyState >= 3) {
                if (!S.playingSent) {
                    S.playingSent = true;
                    fire(S, 'playing');
                }
                resolveWaiters(S);
            } else {
                fire(S, 'waiting');
            }
        } else if (S.readyState >= 3) {
            resolveWaiters(S);
        }
        return played;
    });

    define('pause', () => {
        if (S.web) return mediaProto().pause.call(el);
        if (S.paused) return;
        freeze(S);
        S.paused = true;
        S.playingSent = false;
        if (S.attached) void op({ cmd: 'pause', deck: S.deck });
        fire(S, 'timeupdate');
        fire(S, 'pause');
        abortWaiters(S, 'AbortError', 'The play() request was interrupted by a call to pause().');
    });

    define('load', () => runLoad(S));

    define('canPlayType', (type: string) => {
        const value = String(type || '').toLowerCase();
        if (/mpegurl|dash|vnd\.apple/.test(value)) return '';
        if (/flac|ogg|opus|vorbis|wav|wave|mpeg|mp3|mp4|m4a|aac|alac|aiff|webm|matroska|mka|caf/.test(value)) {
            return 'probably';
        }
        return mediaProto().canPlayType.call(el, type);
    });

    define('removeAttribute', (name: string) => {
        if (String(name).toLowerCase() !== 'src') return elementProto().removeAttribute.call(el, name);
        S.attrSrc = null;
        S.src = '';
        if (S.web) exitWeb(S);
    });

    define('setAttribute', (name: string, value: string) => {
        if (String(name).toLowerCase() === 'src') return setSrc(value);
        return elementProto().setAttribute.call(el, name, value);
    });

    define('getAttribute', (name: string) => {
        if (String(name).toLowerCase() === 'src') return S.attrSrc;
        return elementProto().getAttribute.call(el, name);
    });

    define('hasAttribute', (name: string) => {
        if (String(name).toLowerCase() === 'src') return S.attrSrc !== null;
        return elementProto().hasAttribute.call(el, name);
    });
};

export const restoreElement = (el: HTMLMediaElement): void => {
    const S = STATES.get(el);
    if (!S) return;
    S.token += 1;
    abortWaiters(S);
    clearTimeout(S.seekTimer);
    if (S.gen !== null) GENS.delete(S.gen);
    detach(S);
    for (const name of S.names) Reflect.deleteProperty(el, name);
    STATES.delete(el);
    if (DECKS[S.deck] === S) DECKS[S.deck] = undefined;
    realReset(el);
    try {
        realSet(el, 'volume', S.volume);
        realSet(el, 'muted', S.muted);
        realSet(el, 'playbackRate', S.rate);
        realSet(el, 'preservesPitch', S.preservesPitch);
    } catch {
        return;
    }
};
