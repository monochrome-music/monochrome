import { readBodyWithWatchdog } from './download-stream.js';

export const HEDGE = { afterMs: 6000, minEtaMs: 25000, compareMs: 5000, tickMs: 1000, maxActive: 2, margin: 1.15 };

let activeHedges = 0;

function contentLength(response) {
    const n = parseInt(response.headers.get('Content-Length') || '', 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

function lane(response, totalBytes, parentSignal, onProgress) {
    const ctrl = new AbortController();
    const signal = parentSignal ? AbortSignal.any([parentSignal, ctrl.signal]) : ctrl.signal;
    const l = {
        ctrl,
        response,
        total: totalBytes,
        received: 0,
        startedAt: performance.now(),
        firstByteAt: 0,
        onProgress,
    };
    l.done = readBodyWithWatchdog(response.body, {
        signal,
        totalBytes,
        onProgress: (p) => {
            if (!l.firstByteAt) l.firstByteAt = performance.now();
            l.received = p.receivedBytes;
            l.last = p;
            l.onProgress?.(p);
        },
    });
    return l;
}

function eta(l, now) {
    if (!l.total || !l.received || !l.firstByteAt) return Infinity;
    const elapsed = now - l.firstByteAt;
    if (elapsed <= 0) return Infinity;
    return ((l.total - l.received) * elapsed) / l.received;
}

/** Races an alternate source when the primary download is slow and returns whichever completes first. */
export async function readHedged(response, { signal, totalBytes, onProgress, openAlternate }) {
    const primary = lane(response, totalBytes, signal, onProgress);
    if (!totalBytes || !openAlternate) return { chunks: await primary.done, response };

    return new Promise((resolve, reject) => {
        const lanes = [primary];
        let settled = false;
        let opening = false;
        let hedged = false;
        let holdingSlot = false;
        let decided = false;
        let firstError = null;
        let timer = null;

        const release = () => {
            if (holdingSlot) {
                holdingSlot = false;
                activeHedges -= 1;
            }
        };
        const live = () => lanes.filter((l) => !l.failed && !l.ctrl.signal.aborted);
        const finish = (fn) => {
            if (settled) return;
            settled = true;
            clearInterval(timer);
            for (const l of lanes) if (!l.won) l.ctrl.abort();
            release();
            fn();
        };
        const promote = (l) => {
            for (const other of lanes) other.onProgress = null;
            l.onProgress = onProgress;
            if (l.last) onProgress?.(l.last);
        };
        const settleIfDead = () => {
            if (settled || opening || live().length) return;
            const err = primary.error || firstError;
            const alt = lanes[1];
            const failedLane = primary.failed ? 'primary' : 'alternate';
            if (err && typeof err === 'object') {
                err.failedLane = failedLane;
                if (alt?.failed) err.alternateSource = alt.response.headers.get('X-Source') || null;
            }
            finish(() => reject(err));
        };
        const watch = (l) => {
            l.done.then(
                (chunks) => {
                    if (settled) return;
                    l.won = true;
                    if (l !== primary) promote(l);
                    finish(() => resolve({ chunks, response: l.response }));
                },
                (err) => {
                    l.failed = true;
                    if (l === primary) l.error = err;
                    if (l !== primary) release();
                    if (settled) return;
                    if (signal?.aborted) return finish(() => reject(err));
                    if (!firstError && !l.ctrl.signal.aborted) firstError = err;
                    const rest = live();
                    if (rest.length && l.onProgress) promote(rest[0]);
                    settleIfDead();
                }
            );
        };

        const startHedge = async () => {
            hedged = true;
            opening = true;
            holdingSlot = true;
            activeHedges += 1;
            let res = null;
            try {
                res = await openAlternate(signal);
            } catch {
                res = null;
            }
            opening = false;
            if (settled) {
                res?.body?.cancel().catch(() => {});
                return;
            }
            if (!res?.ok || !res.body) {
                release();
                settleIfDead();
                return;
            }
            const alt = lane(res, contentLength(res), signal, live().length ? null : onProgress);
            lanes.push(alt);
            watch(alt);
        };

        const tick = () => {
            if (settled) return;
            const now = performance.now();
            if (!hedged) {
                if (
                    activeHedges < HEDGE.maxActive &&
                    now - primary.startedAt >= HEDGE.afterMs &&
                    eta(primary, now) > HEDGE.minEtaMs
                ) {
                    void startHedge();
                }
                return;
            }
            const alt = lanes[1];
            if (decided || !alt || alt.failed || !alt.firstByteAt || now - alt.firstByteAt < HEDGE.compareMs) return;
            if (primary.failed) return;
            decided = true;
            if (eta(alt, now) * HEDGE.margin >= eta(primary, now)) {
                alt.ctrl.abort();
                release();
            }
        };

        watch(primary);
        timer = setInterval(tick, HEDGE.tickMs);
    });
}

export function _activeHedges() {
    return activeHedges;
}
