import { binauralDspSettings, exclusiveModeSettings } from './storage.js';
import { CROSSFEED_PRESETS } from './binaural-dsp.js';

const T = typeof window !== 'undefined' ? window.__TAURI_INTERNALS__ : null;

export const isNativeAudio = (() => {
    try {
        return !!(T && window.__MONO_NATIVE_AUDIO__ && localStorage.getItem('native-audio') !== 'off');
    } catch {
        return false;
    }
})();

export const isWindowsDesktop =
    isNativeAudio && typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent || '');

const STATES = new WeakMap();
const DECKS = [];
const GENS = new Map();
const EARLY = new Map();
let manager = null;
const setManager = (m) => {
    manager = m;
};
let chain = Promise.resolve();
let nativeNetFails = 0;
let preferWeb = false;
let cur = null;
let output = null;

const invoke = (cmd, args, options) => T.invoke(cmd, args, options);

function enqueue(fn) {
    const p = chain.then(fn);
    chain = p.catch(() => {});
    return p;
}

function flushOps() {
    const b = cur;
    cur = null;
    if (!b || !b.ops.length) {
        b?.resolve();
        return;
    }
    enqueue(() => invoke('audio_batch', { ops: b.ops })).then(b.resolve, (e) => {
        console.debug('[native-audio]', e);
        b.resolve();
    });
}

function op(o) {
    if (!cur) {
        let resolve;
        const promise = new Promise((r) => (resolve = r));
        cur = { ops: [], promise, resolve };
        queueMicrotask(flushOps);
    }
    cur.ops.push(o);
    return cur.promise;
}

function toArrayBuffer(v) {
    if (v instanceof ArrayBuffer) return v;
    if (ArrayBuffer.isView(v)) return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength);
    if (Array.isArray(v)) return new Uint8Array(v).buffer;
    return new ArrayBuffer(0);
}

function absUrl(src) {
    try {
        return new URL(src, document.baseURI).href;
    } catch {
        return String(src);
    }
}

function localPath(src) {
    const m = /^(?:asset:\/\/localhost|https?:\/\/asset\.localhost)\/(.+)$/.exec(String(src || ''));
    if (!m) return null;
    try {
        return decodeURIComponent(m[1].split(/[?#]/)[0]);
    } catch {
        return null;
    }
}

function isHttp(src) {
    try {
        const u = new URL(src, document.baseURI);
        return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
        return false;
    }
}

async function fetchBytes(url) {
    const r = await fetch(url);
    if (!r.ok && r.status !== 0) throw new Error(`HTTP ${r.status}`);
    const buf = await r.arrayBuffer();
    return { bytes: new Uint8Array(buf), type: r.headers.get('content-type') || '' };
}

function onEvent(ev) {
    if (!ev || typeof ev !== 'object') return;
    switch (ev.type) {
        case 'pos':
            handlePos(ev.decks || []);
            break;
        case 'media':
            handleMedia(ev);
            break;
        case 'device':
            if (ev.error) console.warn('[native-audio] output:', ev.error);
            if (ev.mode) {
                output = ev;
                notifyOutput();
            }
            break;
        case 'rate':
            if (engineInfo && ev.sampleRate) engineInfo.sampleRate = ev.sampleRate;
            break;
        default: {
            const S = GENS.get(ev.gen);
            if (S) {
                handleDeckEvent(S, ev);
            } else if (ev.gen != null) {
                if (!EARLY.has(ev.gen)) EARLY.set(ev.gen, []);
                EARLY.get(ev.gen).push(ev);
                if (EARLY.size > 16) EARLY.delete(EARLY.keys().next().value);
            }
        }
    }
}

function makeChannel(cb) {
    const pending = new Map();
    let next = 0;
    const id = T.transformCallback((raw) => {
        if (!raw || 'end' in raw) return;
        if (raw.index === next) {
            cb(raw.message);
            next += 1;
            while (pending.has(next)) {
                const m = pending.get(next);
                pending.delete(next);
                cb(m);
                next += 1;
            }
        } else {
            pending.set(raw.index, raw.message);
        }
    });
    return { id, toJSON: () => `__CHANNEL__:${id}` };
}

export function getNativeEngineInfo() {
    return engineInfo;
}

export function getOutputStatus() {
    const S = manager?.audio ? STATES.get(manager.audio) : null;
    const web = !isNativeAudio || preferWeb || !!S?.web;
    const exclusive = !web && output?.mode === 'exclusive';
    return {
        ...(output || {}),
        mode: web ? 'web' : output?.mode || 'shared',
        web,
        exclusive,
        bitPerfect: exclusive && !!output?.bitPerfect,
    };
}

export function isExclusiveActive() {
    return getOutputStatus().exclusive;
}

function notifyOutput() {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('native-output', { detail: getOutputStatus() }));
}

export function setExclusiveMode(enabled) {
    if (!isWindowsDesktop) return Promise.resolve(false);
    return invoke('audio_exclusive', { enabled: !!enabled }).catch((e) => {
        console.warn('[native-audio] exclusive mode:', e);
        return false;
    });
}

const MEDIA_PROTO = typeof HTMLMediaElement !== 'undefined' ? HTMLMediaElement.prototype : null;
const ELEMENT_PROTO = typeof Element !== 'undefined' ? Element.prototype : null;

function protoDesc(name) {
    let o = MEDIA_PROTO;
    while (o) {
        const d = Object.getOwnPropertyDescriptor(o, name);
        if (d) return d;
        o = Object.getPrototypeOf(o);
    }
    return null;
}

function realGet(el, name) {
    const d = protoDesc(name);
    return d?.get ? d.get.call(el) : undefined;
}

function realSet(el, name, v) {
    const d = protoDesc(name);
    if (d?.set) d.set.call(el, v);
}

function makeError(code, message) {
    return {
        code,
        message: message || '',
        MEDIA_ERR_ABORTED: 1,
        MEDIA_ERR_NETWORK: 2,
        MEDIA_ERR_DECODE: 3,
        MEDIA_ERR_SRC_NOT_SUPPORTED: 4,
    };
}

function ranges(list) {
    return {
        length: list.length,
        start: (i) => {
            if (i < 0 || i >= list.length) throw new DOMException('Index out of range', 'IndexSizeError');
            return list[i][0];
        },
        end: (i) => {
            if (i < 0 || i >= list.length) throw new DOMException('Index out of range', 'IndexSizeError');
            return list[i][1];
        },
    };
}

function fire(S, type) {
    S.el.dispatchEvent(new Event(type));
}

function abortWaiters(S, name = 'AbortError', msg = 'The play() request was interrupted.') {
    const w = S.waiters;
    S.waiters = [];
    for (const x of w) x.reject(new DOMException(msg, name));
}

function resolveWaiters(S) {
    const w = S.waiters;
    S.waiters = [];
    for (const x of w) x.resolve();
}

function nowTime(S) {
    if (S.seekTarget != null) return S.seekTarget;
    let t = S.t;
    if (S.nativePlaying && S.advancing && !S.paused && S.readyState >= 3) {
        const dt = Math.min(0.3, (performance.now() - S.tAt) / 1000);
        t += dt * S.rate;
    }
    if (Number.isFinite(S.duration)) t = Math.min(t, S.duration);
    return Math.max(0, t);
}

function freeze(S) {
    S.t = nowTime(S);
    S.tAt = performance.now();
    S.advancing = false;
}

function deckOpts(S) {
    return { volume: S.volume, rate: S.rate, preservesPitch: S.preservesPitch, muted: S.muted };
}

function bindGen(S, tok, gen) {
    if (tok !== S.token) return;
    if (S.gen != null) GENS.delete(S.gen);
    S.gen = gen;
    GENS.set(gen, S);
    const early = EARLY.get(gen);
    if (early) {
        EARLY.delete(gen);
        for (const ev of early) handleDeckEvent(S, ev);
    }
}

function useWeb(S, why) {
    if (S.triedWeb || !MEDIA_PROTO) return false;
    S.triedWeb = true;
    console.warn('[native-audio] falling back to web playback:', why);
    enterWeb(S);
    return true;
}

function noteNetFail() {
    nativeNetFails += 1;
    if (nativeNetFails >= 2 && !preferWeb) {
        preferWeb = true;
        console.warn('[native-audio] native engine cannot reach streams, using web playback for this session');
        notifyOutput();
    }
}

function loadFailed(S, tok, err, code = 2) {
    if (tok !== S.token) return;
    if (useWeb(S, err)) return;
    console.warn('[native-audio] load failed:', err);
    S.error = makeError(code, String(err?.message || err || ''));
    S.networkState = 3;
    abortWaiters(S, 'NotSupportedError', 'Failed to load because no supported source was found.');
    fire(S, 'error');
}

function startNative(S, tok) {
    if (preferWeb && useWeb(S, 'session prefers web')) return;
    S.deferred = false;
    S.networkState = 2;
    S.attached = true;
    S.loadedSrc = S.src;
    const deck = S.deck;
    const url = S.src;
    const afterLoad = (gen) => {
        bindGen(S, tok, gen);
        if (tok !== S.token) return gen;
        const ops = [{ cmd: 'set_deck', deck, opts: deckOpts(S) }];
        if (!S.paused) ops.push({ cmd: 'play', deck });
        return invoke('audio_batch', { ops })
            .catch(() => {})
            .then(() => gen);
    };
    const local = localPath(url);
    if (local || isHttp(url)) {
        flushOps();
        S.phase = 'sent';
        const target = local ? `file://${local}` : absUrl(url);
        enqueue(() => invoke('audio_load', { deck, url: target, start: S.startAt }).then(afterLoad)).catch((e) =>
            loadFailed(S, tok, e, 2)
        );
        return;
    }
    S.phase = 'fetching';
    fetchBytes(url)
        .then(({ bytes, type }) => {
            if (tok !== S.token) return null;
            flushOps();
            S.phase = 'sent';
            return enqueue(() =>
                invoke('audio_load_bytes', bytes, {
                    headers: { 'x-deck': String(deck), 'x-start': String(S.startAt || 0), 'x-type': type },
                }).then(afterLoad)
            );
        })
        .catch((e) => loadFailed(S, tok, e, 2));
}

function runLoad(S) {
    S.token += 1;
    const tok = S.token;
    abortWaiters(S);
    const hadNetwork = S.networkState !== 0;
    S.triedWeb = false;
    if (S.web) exitWeb(S);
    if (S.gen != null) GENS.delete(S.gen);
    S.gen = null;
    S.paused = true;
    S.readyState = 0;
    S.seeking = false;
    S.seekTarget = null;
    S.awaitSeek = 0;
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
    if (hadNetwork) fire(S, 'emptied');
    if (!S.src) {
        S.networkState = 0;
        if (S.attached) {
            S.attached = false;
            op({ cmd: 'unload', deck: S.deck });
        }
        return;
    }
    S.networkState = 2;
    if (S.attached) op({ cmd: 'pause', deck: S.deck });
    queueMicrotask(() => {
        if (tok !== S.token) return;
        fire(S, 'loadstart');
        if (tok !== S.token) return;
        if (S.preload === 'none' && S.paused) {
            S.deferred = true;
            S.networkState = 1;
            return;
        }
        startNative(S, tok);
    });
}

function enterWeb(S) {
    if (S.web) return;
    S.web = true;
    S.token += 1;
    if (S.gen != null) GENS.delete(S.gen);
    S.gen = null;
    if (S.attached) {
        S.attached = false;
        op({ cmd: 'unload', deck: S.deck });
    }
    const el = S.el;
    try {
        realSet(el, 'volume', S.volume);
        realSet(el, 'muted', S.muted);
        realSet(el, 'playbackRate', S.rate);
        if (protoDesc('preservesPitch')) realSet(el, 'preservesPitch', S.preservesPitch);
        realSet(el, 'preload', 'auto');
        realSet(el, 'src', S.src);
        MEDIA_PROTO.load.call(el);
        const start = S.startAt || S.t || 0;
        if (start > 0) {
            el.addEventListener(
                'loadedmetadata',
                () => {
                    try {
                        realSet(el, 'currentTime', start);
                    } catch {}
                },
                { once: true }
            );
        }
        const waiters = S.waiters;
        S.waiters = [];
        if (!S.paused) {
            MEDIA_PROTO.play
                .call(el)
                .then(() => waiters.forEach((w) => w.resolve()))
                .catch((e) => waiters.forEach((w) => w.reject(e)));
        } else {
            waiters.forEach((w) => w.reject(new DOMException('interrupted', 'AbortError')));
        }
    } catch (e) {
        console.warn('[native-audio] web fallback failed:', e);
    }
    manager?._onWebMode?.(el);
    notifyOutput();
}

function exitWeb(S) {
    if (!S.web) return;
    const el = S.el;
    try {
        MEDIA_PROTO.pause.call(el);
        ELEMENT_PROTO.removeAttribute.call(el, 'src');
        MEDIA_PROTO.load.call(el);
    } catch {}
    S.web = false;
    manager?._onWebMode?.(el);
    notifyOutput();
}

function finishSeek(S, tok) {
    if (tok !== S.seekTok || S.seekTarget == null) return;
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
}

function doSeek(S, v) {
    v = Math.max(0, v);
    if (Number.isFinite(S.duration)) v = Math.min(v, S.duration);
    S.ended = false;
    if (S.readyState === 0) {
        S.startAt = v;
        S.t = v;
        S.tAt = performance.now();
        if (S.phase === 'sent') op({ cmd: 'seek', deck: S.deck, time: v });
        return;
    }
    const tok = ++S.seekTok;
    S.advancing = false;
    S.lastNativeT = null;
    S.seekTarget = v;
    S.seeking = true;
    S.bufStart = v;
    S.bufferedEnd = v;
    S.eof = false;
    fire(S, 'seeking');
    const p = op({ cmd: 'seek', deck: S.deck, time: v });
    clearTimeout(S.seekTimer);
    p.then(() => {
        if (tok !== S.seekTok) return;
        if (S.paused) {
            finishSeek(S, tok);
        } else {
            S.awaitSeek = tok;
            S.seekTimer = setTimeout(() => finishSeek(S, tok), 3000);
        }
    });
}

function handleDeckEvent(S, ev) {
    if (S.web || ev.gen !== S.gen) return;
    switch (ev.type) {
        case 'meta': {
            const first = !S.meta;
            const duration = ev.duration == null ? Infinity : Number(ev.duration);
            const changed = duration !== S.duration;
            S.meta = ev;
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
                op({ cmd: 'seek', deck: S.deck, time: 0 });
                op({ cmd: 'play', deck: S.deck });
                fire(S, 'timeupdate');
                break;
            }
            const tok = S.token;
            S.ended = true;
            S.nativePlaying = false;
            if (Number.isFinite(S.duration)) S.t = S.duration;
            S.tAt = performance.now();
            fire(S, 'timeupdate');
            if (tok !== S.token) break;
            if (!S.paused) {
                S.paused = true;
                S.playingSent = false;
                fire(S, 'pause');
                if (tok !== S.token) break;
            }
            fire(S, 'ended');
            break;
        }
        case 'error': {
            const code = Number(ev.code) || 3;
            const unreachable = code === 2 && !Number(ev.status) && !S.nativePlaying && !S.loadedData;
            if (unreachable) noteNetFail();
            if ((code === 4 || unreachable) && useWeb(S, ev.message)) break;
            S.error = makeError(code, ev.message);
            S.networkState = code === 4 ? 3 : 1;
            S.nativePlaying = false;
            abortWaiters(S, 'NotSupportedError', ev.message || 'Media error');
            fire(S, 'error');
            break;
        }
    }
}

function handlePos(decks) {
    const now = performance.now();
    for (const d of decks) {
        const S = DECKS[d.deck];
        if (!S || S.web || d.gen !== S.gen) continue;
        const prevEnd = S.bufferedEnd;
        S.bufferedEnd = d.eof && Number.isFinite(S.duration) ? S.duration : Number(d.buffered) || 0;
        S.eof = !!d.eof;
        const wasPlaying = S.nativePlaying;
        S.nativePlaying = !!d.playing;
        const rawT = Number(d.t) || 0;
        S.advancing = S.nativePlaying && S.lastNativeT != null && rawT > S.lastNativeT + 1e-4;
        S.lastNativeT = rawT;
        if (S.seekTarget == null && !S.paused) {
            const t = rawT;
            const guarded = now < S.seekGuard && Math.abs(t - S.t) > 0.5;
            if (!guarded) {
                const ext = nowTime(S);
                const tiny = wasPlaying && S.nativePlaying && !S.paused && t < ext && ext - t < 0.05;
                if (!tiny) {
                    S.t = t;
                    S.tAt = now;
                }
            }
        }
        if (S.bufferedEnd > prevEnd + 0.5) fire(S, 'progress');
        if (!S.paused) fire(S, 'timeupdate');
    }
}

export function nativizeMediaElement(el, deck) {
    if (!isNativeAudio || !el || !MEDIA_PROTO || STATES.has(el)) return;
    try {
        MEDIA_PROTO.pause.call(el);
        if (ELEMENT_PROTO.hasAttribute.call(el, 'src')) {
            ELEMENT_PROTO.removeAttribute.call(el, 'src');
            MEDIA_PROTO.load.call(el);
        }
    } catch {}
    const S = {
        el,
        deck,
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
        rate: realGet(el, 'playbackRate') || 1,
        defaultRate: realGet(el, 'defaultPlaybackRate') || 1,
        volume: realGet(el, 'volume') ?? 1,
        muted: !!realGet(el, 'muted'),
        preservesPitch: realGet(el, 'preservesPitch') ?? true,
        preload: realGet(el, 'preload') || 'auto',
        loop: !!realGet(el, 'loop'),
        seeking: false,
        seekTarget: null,
        seekTok: 0,
        seekTimer: 0,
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
    STATES.set(el, S);
    DECKS[deck] = S;

    const W = (name, nativeGet, nativeSet) => {
        Object.defineProperty(el, name, {
            configurable: true,
            enumerable: true,
            get() {
                return S.web ? realGet(el, name) : nativeGet();
            },
            set(v) {
                if (S.web && name !== 'src') {
                    realSet(el, name, v);
                    if (nativeSet) nativeSet(v, true);
                    return;
                }
                if (nativeSet) nativeSet(v, false);
            },
        });
    };

    const setSrc = (v) => {
        const raw = v == null ? '' : String(v);
        S.attrSrc = raw;
        S.src = raw ? absUrl(raw) : '';
        runLoad(S);
    };

    W('src', () => S.src, setSrc);
    W('currentSrc', () => S.loadedSrc);
    W(
        'currentTime',
        () => nowTime(S),
        (v, web) => {
            v = Number(v);
            if (!Number.isFinite(v) || web) return;
            if (!S.src) return;
            doSeek(S, v);
        }
    );
    W('duration', () => S.duration);
    W('paused', () => S.paused);
    W('ended', () => S.ended);
    W('readyState', () => S.readyState);
    W('networkState', () => S.networkState);
    W('error', () => S.error);
    W('seeking', () => S.seeking);
    W('buffered', () => (S.bufferedEnd > S.bufStart ? ranges([[S.bufStart, S.bufferedEnd]]) : ranges([])));
    W('seekable', () => (Number.isFinite(S.duration) && S.duration > 0 ? ranges([[0, S.duration]]) : ranges([])));
    W('played', () => ranges([]));
    W(
        'volume',
        () => S.volume,
        (v, web) => {
            v = Number(v);
            if (!(v >= 0 && v <= 1))
                throw new DOMException('The volume provided is outside the range [0, 1].', 'IndexSizeError');
            if (S.volume === v) return;
            S.volume = v;
            if (web) return;
            op({ cmd: 'set_deck', deck: S.deck, opts: { volume: v } });
            fire(S, 'volumechange');
        }
    );
    W(
        'muted',
        () => S.muted,
        (v, web) => {
            v = !!v;
            if (S.muted === v) return;
            S.muted = v;
            if (web) return;
            op({ cmd: 'set_deck', deck: S.deck, opts: { muted: v } });
            fire(S, 'volumechange');
        }
    );
    W(
        'playbackRate',
        () => S.rate,
        (v, web) => {
            v = Number(v);
            if (!Number.isFinite(v)) throw new TypeError('playbackRate must be finite');
            if (S.rate === v) return;
            if (!web) freeze(S);
            S.rate = v;
            if (web) return;
            op({ cmd: 'set_deck', deck: S.deck, opts: { rate: v } });
            fire(S, 'ratechange');
        }
    );
    W(
        'defaultPlaybackRate',
        () => S.defaultRate,
        (v) => {
            S.defaultRate = Number(v) || 1;
        }
    );
    const pitch = (v, web) => {
        v = !!v;
        if (S.preservesPitch === v) return;
        S.preservesPitch = v;
        if (web) return;
        op({ cmd: 'set_deck', deck: S.deck, opts: { preservesPitch: v } });
    };
    W('preservesPitch', () => S.preservesPitch, pitch);
    W('webkitPreservesPitch', () => S.preservesPitch, pitch);
    W(
        'preload',
        () => S.preload,
        (v) => {
            const p = String(v);
            S.preload = p === 'none' || p === 'metadata' ? p : 'auto';
            if (!S.web && S.deferred && S.preload !== 'none' && S.src) startNative(S, S.token);
        }
    );
    W(
        'loop',
        () => S.loop,
        (v) => {
            S.loop = !!v;
        }
    );

    const define = (name, fn) =>
        Object.defineProperty(el, name, { configurable: true, writable: true, enumerable: false, value: fn });

    define('play', function play() {
        if (S.web) return MEDIA_PROTO.play.call(el);
        if (!S.src || (S.error && S.error.code === 4)) {
            return Promise.reject(new DOMException('The element has no supported sources.', 'NotSupportedError'));
        }
        if (S.error) S.error = null;
        if (S.ended && !S.loop) {
            S.ended = false;
            doSeek(S, 0);
        }
        const p = new Promise((resolve, reject) => S.waiters.push({ resolve, reject }));
        manager?._onDeckPlay?.(el);
        if (S.paused) {
            S.paused = false;
            S.tAt = performance.now();
            fire(S, 'play');
            if (S.paused) return p;
            if (S.deferred) startNative(S, S.token);
            if (S.attached) op({ cmd: 'play', deck: S.deck });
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
        return p;
    });

    define('pause', function pause() {
        if (S.web) return MEDIA_PROTO.pause.call(el);
        if (S.paused) return;
        freeze(S);
        S.paused = true;
        S.playingSent = false;
        if (S.attached) op({ cmd: 'pause', deck: S.deck });
        fire(S, 'timeupdate');
        fire(S, 'pause');
        abortWaiters(S, 'AbortError', 'The play() request was interrupted by a call to pause().');
    });

    define('load', function load() {
        runLoad(S);
    });

    define('canPlayType', function canPlayType(type) {
        const t = String(type || '').toLowerCase();
        if (/mpegurl|dash|vnd\.apple/.test(t)) return '';
        if (/flac|ogg|opus|vorbis|wav|wave|mpeg|mp3|mp4|m4a|aac|alac|aiff|webm|matroska|mka|caf/.test(t)) {
            return 'probably';
        }
        return MEDIA_PROTO.canPlayType.call(el, type);
    });

    define('removeAttribute', function removeAttribute(name) {
        if (String(name).toLowerCase() === 'src') {
            S.attrSrc = null;
            S.src = '';
            if (S.web) {
                exitWeb(S);
            }
            return;
        }
        return ELEMENT_PROTO.removeAttribute.call(el, name);
    });

    define('setAttribute', function setAttribute(name, value) {
        if (String(name).toLowerCase() === 'src') return setSrc(value);
        return ELEMENT_PROTO.setAttribute.call(el, name, value);
    });

    define('getAttribute', function getAttribute(name) {
        if (String(name).toLowerCase() === 'src') return S.attrSrc;
        return ELEMENT_PROTO.getAttribute.call(el, name);
    });

    define('hasAttribute', function hasAttribute(name) {
        if (String(name).toLowerCase() === 'src') return S.attrSrc != null;
        return ELEMENT_PROTO.hasAttribute.call(el, name);
    });
}

export function isNativeElement(el) {
    const S = el && STATES.get(el);
    return !!S && !S.web;
}

export function nativeDeckOf(el) {
    return STATES.get(el)?.deck ?? -1;
}

class ParamShim {
    constructor(target, real, mgr) {
        this._target = target;
        this._real = real;
        this._mgr = mgr;
        this._v = real ? real.value : 1;
        this._curve = null;
    }
    get defaultValue() {
        return this._real ? this._real.defaultValue : 1;
    }
    get minValue() {
        return this._real ? this._real.minValue : -3.4028234663852886e38;
    }
    get maxValue() {
        return this._real ? this._real.maxValue : 3.4028234663852886e38;
    }
    get automationRate() {
        return this._real ? this._real.automationRate : 'a-rate';
    }
    set automationRate(v) {
        if (this._real) this._real.automationRate = v;
    }
    get value() {
        const c = this._curve;
        if (!c) return this._v;
        const p = (performance.now() - c.at) / c.ms;
        if (p < 0) return c.from;
        if (p >= 1) {
            this._v = c.end;
            this._curve = null;
            return this._v;
        }
        const pts = c.pts;
        const x = p * (pts.length - 1);
        const i = Math.floor(x);
        const b = pts[Math.min(i + 1, pts.length - 1)];
        return pts[i] + (b - pts[i]) * (x - i);
    }
    set value(v) {
        v = Number(v);
        if (!Number.isFinite(v)) return;
        try {
            if (this._real) this._real.value = v;
        } catch {}
        this._curve = null;
        this._v = v;
        op({ cmd: 'param', target: this._target, value: v, smooth: true });
    }
    _delay(t) {
        const ctx = this._mgr?.audioContext;
        if (!ctx || ctx.state !== 'running' || !Number.isFinite(t)) return 0;
        return Math.max(0, t - ctx.currentTime);
    }
    _schedule(pts, delay, dur) {
        const from = this.value;
        this._curve = {
            pts,
            at: performance.now() + delay * 1000,
            ms: Math.max(1, dur * 1000),
            end: pts[pts.length - 1],
            from,
        };
        op({ cmd: 'fade', target: this._target, curve: pts, delay, duration: dur });
    }
    setValueAtTime(v, t) {
        this._real?.setValueAtTime(v, t);
        v = Number(v);
        const d = this._delay(t);
        if (d < 0.005) {
            this._curve = null;
            this._v = v;
            op({ cmd: 'param', target: this._target, value: v, smooth: false });
        } else {
            this._schedule([v, v], d, 0.001);
        }
        return this;
    }
    setTargetAtTime(v, t, tau) {
        this._real?.setTargetAtTime(v, t, tau);
        v = Number(v);
        const d = this._delay(t);
        if (d < 0.005) {
            this._curve = null;
            this._v = v;
            op({ cmd: 'param', target: this._target, value: v, smooth: true });
        } else {
            this._schedule([this.value, v], d, Math.max(0.005, Number(tau) * 3 || 0.03));
        }
        return this;
    }
    linearRampToValueAtTime(v, t) {
        this._real?.linearRampToValueAtTime(v, t);
        const dur = this._delay(t);
        const start = this.value;
        if (dur < 0.005) {
            this._curve = null;
            this._v = Number(v);
            op({ cmd: 'param', target: this._target, value: this._v, smooth: true });
        } else {
            this._schedule([start, Number(v)], 0, dur);
        }
        return this;
    }
    exponentialRampToValueAtTime(v, t) {
        this._real?.exponentialRampToValueAtTime(v, t);
        const real = this._real;
        this._real = null;
        try {
            this.linearRampToValueAtTime(v, t);
        } finally {
            this._real = real;
        }
        return this;
    }
    setValueCurveAtTime(values, t, duration) {
        this._real?.setValueCurveAtTime(values, t, duration);
        const pts = Array.from(values, Number).filter(Number.isFinite);
        if (!pts.length) return this;
        this._schedule(pts, this._delay(t), Math.max(0, Number(duration) || 0));
        return this;
    }
    cancelScheduledValues(t) {
        this._real?.cancelScheduledValues(t);
        if (this._curve) {
            const v = this.value;
            this._curve = null;
            this._v = v;
            op({ cmd: 'param', target: this._target, value: v, smooth: false });
        }
        return this;
    }
    cancelAndHoldAtTime(t) {
        try {
            this._real?.cancelAndHoldAtTime?.(t);
        } catch {}
        const real = this._real;
        this._real = null;
        try {
            this.cancelScheduledValues(t);
        } finally {
            this._real = real;
        }
        return this;
    }
}

const TAP_WORKLET = `
class MonoNativeTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(8192);
    this.len = 0;
    this.pos = 0;
    this.sr = sampleRate;
    this.port.onmessage = (e) => {
      const { sr, data } = e.data;
      if (sr > 0) this.sr = sr;
      const n = data.length >> 1;
      if (!n) return;
      this.compact();
      if (this.buf.length < (this.len + n) * 2) {
        const nb = new Float32Array(Math.max((this.len + n) * 2, this.buf.length * 2));
        nb.set(this.buf.subarray(0, this.len * 2));
        this.buf = nb;
      }
      this.buf.set(data, this.len * 2);
      this.len += n;
      const max = Math.floor(this.sr * 0.3);
      if (this.len - this.pos > max) this.pos = this.len - Math.floor(this.sr * 0.1);
    };
  }
  compact() {
    const drop = Math.floor(this.pos);
    if (drop > 0) {
      this.buf.copyWithin(0, drop * 2, this.len * 2);
      this.len -= drop;
      this.pos -= drop;
    }
  }
  process(_inputs, outputs) {
    const o = outputs[0];
    const L = o[0];
    const R = o[1];
    if (!L) return true;
    const step = this.sr / sampleRate;
    const b = this.buf;
    for (let i = 0; i < L.length; i++) {
      const i0 = Math.floor(this.pos);
      if (i0 + 1 >= this.len) {
        L[i] = 0;
        if (R) R[i] = 0;
        continue;
      }
      const f = this.pos - i0;
      const a = i0 * 2;
      L[i] = b[a] + (b[a + 2] - b[a]) * f;
      if (R) R[i] = b[a + 1] + (b[a + 3] - b[a + 1]) * f;
      this.pos += step;
    }
    return true;
  }
}
registerProcessor('mono-native-tap', MonoNativeTap);
`;

const HRTF_SR = 48000;

async function buildHrtf(preset) {
    const { generateHRTFSet, CHANNEL_ANGLES_51 } = await import('./hrtf-generator.js');
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new OAC(2, 1, HRTF_SR);
    const set = await generateHRTFSet(ctx, preset);
    const lfe = new Set(CHANNEL_ANGLES_51.filter((c) => c.isLFE).map((c) => c.index));
    return [...set].map(([index, v]) => ({
        index,
        lfe: lfe.has(index),
        left: Array.from(v.left.getChannelData(0)),
        right: Array.from(v.right.getChannelData(0)),
        sampleRate: v.left.sampleRate || HRTF_SR,
    }));
}

const NO_WRAP = new Set([
    'constructor',
    'init',
    'changeSource',
    'createCrossfadeOutput',
    'resume',
    'setVolume',
    'onGraphChange',
    'exportEQToText',
]);

export function makeNativeManager(Base) {
    class NativeAudioContextManager extends Base {
        constructor() {
            super();
            this._tapActive = false;
            this._tapTimer = 0;
            this._tapBusy = false;
            this._tapNode = null;
            this._tapModule = null;
            this._nativeIn = null;
            this._silent = null;
            this._webSources = new Map();
            this._dspTimer = 0;
            this._dspChain = Promise.resolve();
            this._hrtfKey = null;
            setManager(this);
            this._dspDirty();
        }

        _isNative(el) {
            return isNativeElement(el);
        }

        _ensureNativeIn() {
            if (!this._nativeIn && this.audioContext) this._nativeIn = this.audioContext.createGain();
            return this._nativeIn;
        }

        _createSource(el) {
            if (this._isNative(el)) return this._ensureNativeIn();
            let s = this._webSources.get(el);
            if (!s) {
                s = super._createSource(el);
                this._webSources.set(el, s);
            }
            return s;
        }

        _autoResume() {
            return this._wantCtx();
        }

        _wantCtx() {
            return this._tapActive || (!!this.audio && !this._isNative(this.audio));
        }

        _syncCtx() {
            const ctx = this.audioContext;
            if (!ctx) return;
            const want = this._wantCtx();
            if (want && ctx.state !== 'running' && ctx.state !== 'closed') {
                ctx.resume().catch(() => {});
            } else if (!want && ctx.state === 'running') {
                ctx.suspend().catch(() => {});
            }
        }

        init(el) {
            const was = this.isInitialized;
            super.init(el);
            if (!was && this.isInitialized) {
                if (this.volumeNode) {
                    this._masterShim = new ParamShim('master', this.volumeNode.gain, this);
                    this._masterShim._v = this.currentVolume;
                    Object.defineProperty(this.volumeNode, 'gain', {
                        configurable: true,
                        value: this._masterShim,
                    });
                }
                op({ cmd: 'param', target: 'master', value: this.currentVolume, smooth: false });
                if (this._isNative(this.audio)) this._connectGraph();
                this._syncCtx();
            }
            if (this._isNative(el)) op({ cmd: 'main', deck: nativeDeckOf(el) });
        }

        changeSource(el) {
            super.changeSource(el);
            if (this._isNative(el)) op({ cmd: 'main', deck: nativeDeckOf(el) });
            this._syncCtx();
            notifyOutput();
        }

        _onDeckPlay(el) {
            if (this.audio === el) op({ cmd: 'main', deck: nativeDeckOf(el) });
        }

        _onWebMode(el) {
            this.sources.delete(el);
            if (this.audio === el && this.audioContext) {
                try {
                    this.source = this._createSource(el);
                    this.sources.set(el, this.source);
                } catch (e) {
                    console.warn('[native-audio] web source failed:', e);
                }
                if (this.isInitialized) this._connectGraph();
            }
            this._syncCtx();
        }

        createCrossfadeOutput(el) {
            if (!this._isNative(el)) return super.createCrossfadeOutput(el);
            const target = String(nativeDeckOf(el));
            op({ cmd: 'param', target, value: 0, smooth: false });
            const gain = new ParamShim(target, null, this);
            gain._v = 0;
            return {
                gainNode: { gain },
                disconnect() {
                    op({ cmd: 'param', target, value: 0, smooth: false });
                },
            };
        }

        _connectGraph() {
            this._dspDirty();
            if (!this._isNative(this.audio)) return super._connectGraph();
            if (!this.isInitialized || !this.audioContext) return;
            const sd = (n) => {
                try {
                    n?.disconnect();
                } catch {}
            };
            this._webSources.forEach(sd);
            sd(this.analyser);
            sd(this.volumeNode);
            const ctx = this.audioContext;
            const input = this._ensureNativeIn();
            this.source = input;
            try {
                input.connect(this.analyser);
            } catch {}
            if (!this._silent) {
                this._silent = ctx.createGain();
                this._silent.gain.value = 0;
                this._silent.connect(ctx.destination);
            }
            this.analyser.connect(this._silent);
            this._notifyGraphChange();
        }

        async resume() {
            if (!this.audioContext) return false;
            this._syncCtx();
            if (!this._isNative(this.audio)) return super.resume();
            return true;
        }

        async notifyBinauralChannelCount() {}

        setTapActive(active) {
            active = !!active;
            if (this._tapActive === active) return;
            this._tapActive = active;
            this._syncCtx();
            if (active) {
                void this._startTap();
            } else {
                clearInterval(this._tapTimer);
                this._tapTimer = 0;
                invoke('audio_tap', { enabled: false }).catch(() => {});
            }
        }

        async _startTap() {
            const ctx = this.audioContext;
            if (!ctx) return;
            try {
                if (!this._tapNode) {
                    if (!this._tapModule) {
                        const url = URL.createObjectURL(new Blob([TAP_WORKLET], { type: 'application/javascript' }));
                        this._tapModule = ctx.audioWorklet.addModule(url);
                    }
                    await this._tapModule;
                    this._tapNode = new AudioWorkletNode(ctx, 'mono-native-tap', {
                        numberOfInputs: 0,
                        numberOfOutputs: 1,
                        outputChannelCount: [2],
                    });
                    this._tapNode.connect(this._ensureNativeIn());
                }
            } catch (e) {
                console.warn('[native-audio] tap unavailable:', e);
                return;
            }
            if (!this._tapActive) return;
            await invoke('audio_tap', { enabled: true }).catch(() => {});
            clearInterval(this._tapTimer);
            this._tapTimer = setInterval(() => this._pollTap(), 40);
        }

        async _pollTap() {
            if (this._tapBusy || !this._tapNode) return;
            this._tapBusy = true;
            try {
                const buf = toArrayBuffer(await invoke('audio_tap_read'));
                if (buf.byteLength > 4) {
                    const sr = new DataView(buf).getFloat32(0, true);
                    const data = new Float32Array(buf, 4, (buf.byteLength - 4) >> 2);
                    const copy = new Float32Array(data);
                    this._tapNode.port.postMessage({ sr, data: copy }, [copy.buffer]);
                }
            } catch {
            } finally {
                this._tapBusy = false;
            }
        }

        _dspDirty() {
            if (this._dspTimer) return;
            this._dspTimer = setTimeout(() => {
                this._dspTimer = 0;
                this._dspChain = this._dspChain.then(() => this._pushDsp()).catch(() => {});
            }, 30);
        }

        _dspSnapshot() {
            const freqs = this.frequencies || [];
            const bands = freqs.map((freq, i) => ({
                freq: Number(freq),
                type: (this.currentTypes && this.currentTypes[i]) || 'peaking',
                q: this.currentQs && this.currentQs[i] > 0 ? Number(this.currentQs[i]) : this._calculateQ(i),
                gain: Number(this.currentGains?.[i]) || 0,
                channel: (this.currentChannels && this.currentChannels[i]) || 'stereo',
            }));
            const geqQ = 2.5 * Math.sqrt(16 / (this.geqBandCount || 16));
            const geqBands = (this.geqFrequencies || []).map((freq, i) => ({
                freq: Number(freq),
                type: 'peaking',
                q: geqQ,
                gain: Number(this.geqGains?.[i]) || 0,
                channel: 'stereo',
            }));
            const enabled = !!this.isBinauralEnabled;
            const level = binauralDspSettings.getCrossfeedLevel();
            const cf = CROSSFEED_PRESETS[level] || CROSSFEED_PRESETS.medium;
            return {
                eqEnabled: !!this.isEQEnabled,
                preampDb: Number(this.preamp) || 0,
                bands,
                msEnabled: !!this.msEnabled,
                geqEnabled: !!this.isGraphicEQEnabled,
                geqPreampDb: Number(this.geqPreamp) || 0,
                geqBands,
                mono: !!this.isMonoAudioEnabled,
                binaural: {
                    enabled,
                    multichannel: enabled,
                    crossfeed: {
                        enabled: !!binauralDspSettings.getCrossfeedEnabled(),
                        cutoff: cf.cutoff,
                        crossGainDb: cf.crossGainDb,
                        delayMs: cf.delayMs,
                    },
                    wideningEnabled: !!binauralDspSettings.getWideningEnabled(),
                    wideningAmount: Math.max(0, Math.min(2, Number(binauralDspSettings.getWideningAmount()) || 0)),
                    hrtf: [],
                },
            };
        }

        async _pushDsp() {
            const config = this._dspSnapshot();
            if (config.binaural.enabled) {
                const key = binauralDspSettings.getHrtfPreset() || 'studio';
                if (key !== this._hrtfKey) {
                    try {
                        config.binaural.hrtf = await buildHrtf(key);
                        this._hrtfKey = key;
                    } catch (e) {
                        console.warn('[native-audio] HRTF generation failed:', e);
                    }
                }
            }
            await enqueue(() => invoke('audio_dsp', { config })).catch((e) =>
                console.warn('[native-audio] dsp config rejected:', e)
            );
        }
    }

    const proto = NativeAudioContextManager.prototype;
    for (const name of Object.getOwnPropertyNames(Base.prototype)) {
        if (NO_WRAP.has(name) || name.startsWith('_') || /^(get|is)[A-Z]/.test(name)) continue;
        if (Object.prototype.hasOwnProperty.call(proto, name)) continue;
        const d = Object.getOwnPropertyDescriptor(Base.prototype, name);
        if (!d || typeof d.value !== 'function') continue;
        const orig = d.value;
        Object.defineProperty(proto, name, {
            configurable: true,
            writable: true,
            value: function (...args) {
                const r = orig.apply(this, args);
                this._dspDirty();
                if (r && typeof r.then === 'function')
                    r.then(
                        () => this._dspDirty(),
                        () => {}
                    );
                return r;
            },
        });
    }

    return NativeAudioContextManager;
}

export async function nativePeaks(url) {
    let buf;
    const local = localPath(url);
    if (local || isHttp(url)) {
        buf = await invoke('audio_peaks', { url: local ? `file://${local}` : absUrl(url) });
    } else {
        const { bytes, type } = await fetchBytes(url);
        buf = await invoke('audio_peaks_bytes', bytes, { headers: { 'x-type': type } });
    }
    buf = toArrayBuffer(buf);
    if (buf.byteLength < 8) throw new Error('empty peaks');
    const duration = new DataView(buf).getFloat64(0, true);
    const peaks = new Float32Array(buf.slice(8));
    return { peaks, duration };
}

const mediaHandlers = new Map();
const mediaState = { metadata: null, playbackState: 'none', position: null, metaTimer: 0, lastDuration: null };

function pickArtwork(list) {
    if (!list || !list.length) return null;
    let best = null;
    let bestSize = -1;
    for (const a of list) {
        const src = a?.src ? absUrl(a.src) : '';
        if (!/^https?:/i.test(src)) continue;
        const size = String(a.sizes || '')
            .split(/\s+/)
            .map((s) => parseInt(s, 10) || 0)
            .reduce((m, v) => Math.max(m, v), 0);
        if (size > bestSize) {
            best = src;
            bestSize = size;
        }
    }
    return best;
}

function sendMetadata() {
    clearTimeout(mediaState.metaTimer);
    mediaState.metaTimer = setTimeout(() => {
        const m = mediaState.metadata;
        if (!m || !m.title) return;
        const duration = mediaState.position?.duration;
        invoke('media_metadata', {
            title: String(m.title || ''),
            artist: String(m.artist || ''),
            album: String(m.album || ''),
            artwork: pickArtwork(m.artwork),
            duration: Number.isFinite(duration) && duration > 0 ? duration : null,
        }).catch(() => {});
    }, 40);
}

function currentMediaPosition() {
    const p = mediaState.position;
    if (!p) return null;
    let pos = p.position;
    if (mediaState.playbackState === 'playing') pos += ((performance.now() - p.at) / 1000) * (p.playbackRate || 1);
    if (Number.isFinite(p.duration)) pos = Math.min(pos, p.duration);
    return Math.max(0, pos);
}

function sendPlayback() {
    const s = mediaState.playbackState;
    invoke('media_playback', {
        state: s === 'playing' ? 'playing' : s === 'paused' ? 'paused' : 'stopped',
        position: currentMediaPosition(),
    }).catch(() => {});
}

function handleMedia(ev) {
    let action = ev.action;
    if (action === 'toggle') action = mediaState.playbackState === 'playing' ? 'pause' : 'play';
    if (action === 'raise') return;
    const h = mediaHandlers.get(action);
    if (!h) return;
    const details = { action };
    if (ev.seekOffset != null) details.seekOffset = ev.seekOffset;
    if (ev.seekTime != null) details.seekTime = ev.seekTime;
    try {
        h(details);
    } catch (e) {
        console.warn('[native-audio] media handler failed:', e);
    }
}

function installMediaSession() {
    const session = {
        get metadata() {
            return mediaState.metadata;
        },
        set metadata(m) {
            mediaState.metadata = m || null;
            sendMetadata();
        },
        get playbackState() {
            return mediaState.playbackState;
        },
        set playbackState(s) {
            const v = s === 'playing' || s === 'paused' ? s : 'none';
            if (mediaState.position) {
                mediaState.position.position = currentMediaPosition() ?? mediaState.position.position;
                mediaState.position.at = performance.now();
            }
            mediaState.playbackState = v;
            sendPlayback();
        },
        setActionHandler(action, handler) {
            if (typeof handler === 'function') mediaHandlers.set(action, handler);
            else mediaHandlers.delete(action);
        },
        setPositionState(state) {
            if (!state) {
                mediaState.position = null;
                return;
            }
            const duration = Number(state.duration);
            mediaState.position = {
                duration,
                position: Number(state.position) || 0,
                playbackRate: Number(state.playbackRate) || 1,
                at: performance.now(),
            };
            if (duration !== mediaState.lastDuration) {
                mediaState.lastDuration = duration;
                sendMetadata();
            }
            sendPlayback();
        },
        setCameraActive() {},
        setMicrophoneActive() {},
    };
    try {
        Object.defineProperty(navigator, 'mediaSession', { configurable: true, get: () => session });
    } catch (e) {
        console.warn('[native-audio] mediaSession override failed:', e);
    }
}

let engineInfo = null;
if (isNativeAudio) {
    const channel = makeChannel(onEvent);
    enqueue(() =>
        invoke('audio_init', { channel }).then((info) => {
            engineInfo = info;
            if (isWindowsDesktop && exclusiveModeSettings.isEnabled()) void setExclusiveMode(true);
            return info;
        })
    ).catch((e) => {
        preferWeb = true;
        console.warn('[native-audio] init failed, using web playback:', e);
        notifyOutput();
    });
    installMediaSession();
}
