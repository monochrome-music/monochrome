import { contentLength, readBodyWithWatchdog, type BytesListener } from './stream';

export const HEDGE = { afterMs: 6000, minEtaMs: 25_000, compareMs: 5000, tickMs: 1000, maxActive: 2, margin: 1.15 };

let activeHedges = 0;

export const activeHedgeCount = (): number => activeHedges;

interface HedgeFailure {
    lane: 'primary' | 'alternate';
    alternateSource: string | null;
}

const failures = new WeakMap<object, HedgeFailure>();

export const hedgeFailure = (error: unknown): HedgeFailure | null =>
    typeof error === 'object' && error !== null ? (failures.get(error) ?? null) : null;

interface Lane {
    ctrl: AbortController;
    response: Response;
    total: number | null;
    received: number;
    startedAt: number;
    firstByteAt: number;
    last: [number, number | null] | null;
    onProgress: BytesListener | null;
    done: Promise<Uint8Array<ArrayBuffer>[]>;
    failed: boolean;
    error: unknown;
    won: boolean;
}

interface HedgedRead {
    chunks: Uint8Array<ArrayBuffer>[];
    response: Response;
}

interface HedgeOptions {
    signal?: AbortSignal | undefined;
    totalBytes: number | null;
    onProgress?: BytesListener | undefined;
    openAlternate?: ((signal: AbortSignal | undefined) => Promise<Response | null>) | undefined;
}

const openLane = (
    response: Response,
    body: ReadableStream<Uint8Array<ArrayBuffer>>,
    total: number | null,
    parent: AbortSignal | undefined,
    onProgress: BytesListener | null
): Lane => {
    const ctrl = new AbortController();
    const lane: Lane = {
        ctrl,
        response,
        total,
        received: 0,
        startedAt: performance.now(),
        firstByteAt: 0,
        last: null,
        onProgress,
        done: Promise.resolve([]),
        failed: false,
        error: null,
        won: false,
    };
    lane.done = readBodyWithWatchdog(body, {
        signal: parent ? AbortSignal.any([parent, ctrl.signal]) : ctrl.signal,
        totalBytes: total,
        onProgress: (received, totalBytes) => {
            if (!lane.firstByteAt) lane.firstByteAt = performance.now();
            lane.received = received;
            lane.last = [received, totalBytes];
            lane.onProgress?.(received, totalBytes);
        },
    });
    return lane;
};

const eta = (lane: Lane, now: number): number => {
    if (!lane.total || !lane.received || !lane.firstByteAt) return Infinity;
    const elapsed = now - lane.firstByteAt;
    return elapsed > 0 ? ((lane.total - lane.received) * elapsed) / lane.received : Infinity;
};

export const readHedged = async (
    response: Response,
    body: ReadableStream<Uint8Array<ArrayBuffer>>,
    { signal, totalBytes, onProgress, openAlternate }: HedgeOptions
): Promise<HedgedRead> => {
    const primary = openLane(response, body, totalBytes, signal, onProgress ?? null);
    if (!totalBytes || !openAlternate) return { chunks: await primary.done, response };

    return new Promise((resolve, reject) => {
        const lanes = [primary];
        let settled = false;
        let opening = false;
        let hedged = false;
        let holdingSlot = false;
        let decided = false;
        let firstError: unknown = null;

        const release = () => {
            if (!holdingSlot) return;
            holdingSlot = false;
            activeHedges -= 1;
        };
        const live = () => lanes.filter((lane) => !lane.failed && !lane.ctrl.signal.aborted);
        const finish = (settle: () => void) => {
            if (settled) return;
            settled = true;
            clearInterval(timer);
            for (const lane of lanes) if (!lane.won) lane.ctrl.abort();
            release();
            settle();
        };
        const promote = (lane: Lane) => {
            for (const other of lanes) other.onProgress = null;
            lane.onProgress = onProgress ?? null;
            if (lane.last) onProgress?.(...lane.last);
        };
        const settleIfDead = () => {
            if (settled || opening || live().length) return;
            const error = primary.failed ? primary.error : firstError;
            if (typeof error === 'object' && error !== null) {
                const alternate = lanes[1];
                failures.set(error, {
                    lane: primary.failed ? 'primary' : 'alternate',
                    alternateSource: alternate?.failed ? alternate.response.headers.get('X-Source') : null,
                });
            }
            finish(() => reject(error));
        };
        const watch = (lane: Lane) => {
            lane.done.then(
                (chunks) => {
                    if (settled) return;
                    lane.won = true;
                    if (lane !== primary) promote(lane);
                    finish(() => resolve({ chunks, response: lane.response }));
                },
                (error: unknown) => {
                    lane.failed = true;
                    lane.error = error;
                    if (lane !== primary) release();
                    if (settled) return;
                    if (signal?.aborted) return finish(() => reject(error));
                    if (!firstError && !lane.ctrl.signal.aborted) firstError = error;
                    const rest = live();
                    if (rest[0] && lane.onProgress) promote(rest[0]);
                    settleIfDead();
                }
            );
        };

        const startHedge = async () => {
            hedged = true;
            opening = true;
            holdingSlot = true;
            activeHedges += 1;
            const alternate = await openAlternate(signal).catch(() => null);
            opening = false;
            if (settled) {
                alternate?.body?.cancel().catch(() => undefined);
                return;
            }
            if (!alternate?.ok || !alternate.body) {
                release();
                settleIfDead();
                return;
            }
            const lane = openLane(
                alternate,
                alternate.body,
                contentLength(alternate),
                signal,
                live().length ? null : (onProgress ?? null)
            );
            lanes.push(lane);
            watch(lane);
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
            const alternate = lanes[1];
            if (decided || !alternate || alternate.failed || !alternate.firstByteAt) return;
            if (now - alternate.firstByteAt < HEDGE.compareMs || primary.failed) return;
            decided = true;
            if (eta(alternate, now) * HEDGE.margin >= eta(primary, now)) {
                alternate.ctrl.abort();
                release();
            }
        };

        const timer = setInterval(tick, HEDGE.tickMs);
        watch(primary);
    });
};
