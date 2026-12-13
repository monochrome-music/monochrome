import { isAbortError } from '@/lib/async';

const BULK_CONCURRENCY = 6;
const RETRY_CONCURRENCY = 2;

type Settled<T, R> =
    { index: number; item: T; ok: true; value: R } | { index: number; item: T; ok: false; error: unknown };

interface InOrderOptions {
    signal: AbortSignal;
    concurrency?: number;
}

export async function* settleInOrder<T, R>(
    items: readonly T[],
    worker: (item: T, index: number) => Promise<R>,
    { signal, concurrency = BULK_CONCURRENCY }: InOrderOptions
): AsyncGenerator<Settled<T, R>> {
    const jobs: (Promise<Settled<T, R>> | null)[] = [];
    let started = 0;
    let running = 0;
    let consumed = 0;

    const run = (index: number): Promise<Settled<T, R>> => {
        const item = items[index] as T;
        running += 1;
        return worker(item, index)
            .then(
                (value): Settled<T, R> => ({ index, item, ok: true, value }),
                (error: unknown): Settled<T, R> => ({ index, item, ok: false, error })
            )
            .finally(() => {
                running -= 1;
                pump();
            });
    };

    const pump = () => {
        while (
            !signal.aborted &&
            started < items.length &&
            running < concurrency &&
            started < consumed + concurrency * 2
        ) {
            jobs[started] = run(started);
            started += 1;
        }
    };

    for (let index = 0; index < items.length; index++) {
        signal.throwIfAborted();
        consumed = index;
        pump();
        const result = await jobs[index];
        jobs[index] = null;
        if (!result) return;
        if (!result.ok && (isAbortError(result.error) || signal.aborted)) throw result.error;
        yield result;
    }
}

export async function* settleWithRetry<T, R>(
    items: readonly T[],
    worker: (item: T, index: number) => Promise<R>,
    options: InOrderOptions
): AsyncGenerator<Settled<T, R>> {
    const failed: Settled<T, R>[] = [];
    for await (const result of settleInOrder(items, worker, options)) {
        if (result.ok) yield result;
        else failed.push(result);
    }
    if (!failed.length) return;
    options.signal.throwIfAborted();
    const retry = settleInOrder(
        failed.map((result) => result.item),
        (item, index) => worker(item, failed[index]?.index ?? index),
        { signal: options.signal, concurrency: RETRY_CONCURRENCY }
    );
    for await (const result of retry) {
        const first = failed[result.index] as Settled<T, R>;
        yield result.ok
            ? { ...result, index: first.index }
            : { index: first.index, item: first.item, ok: false, error: result.error };
    }
}
