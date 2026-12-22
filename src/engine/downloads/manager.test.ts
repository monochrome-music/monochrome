import { describe, expect, test } from 'vitest';
import { DownloadManager } from './manager';

type Spec = Parameters<DownloadManager['enqueue']>[0];

const deferred = () => {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    return { promise, resolve };
};

const spec = (key: string, run: Spec['run']): Spec => ({
    key,
    kind: 'track',
    title: key,
    subtitle: '',
    cover: null,
    total: 1,
    run,
});

const until = async (check: () => boolean) => {
    for (let i = 0; i < 50 && !check(); i++) await new Promise((r) => setTimeout(r, 1));
    expect(check()).toBe(true);
};

const waitForAbort = (signal: AbortSignal) =>
    new Promise<void>((_, reject) =>
        signal.addEventListener('abort', () => reject(new DOMException('x', 'AbortError')))
    );

describe('DownloadManager', () => {
    test('respects concurrency and rejects duplicate keys', async () => {
        const manager = new DownloadManager(1);
        const gate = deferred();
        const a = manager.enqueue(spec('a', () => gate.promise));
        const b = manager.enqueue(spec('b', async () => undefined));
        expect(manager.enqueue(spec('a', async () => undefined))).toBeNull();
        expect(manager.snapshot().map((job) => job.status)).toEqual(['running', 'queued']);
        gate.resolve();
        await until(() => manager.snapshot().every((job) => job.status === 'completed'));
        expect([a, b].every(Boolean)).toBe(true);
    });

    test('cancel aborts the running job and retry runs it again', async () => {
        const manager = new DownloadManager(2);
        let runs = 0;
        const id = manager.enqueue(
            spec('x', ({ signal }) => {
                runs++;
                return runs === 1 ? waitForAbort(signal) : Promise.resolve();
            })
        );
        if (!id) throw new Error('not enqueued');
        manager.cancel(id);
        expect(manager.snapshot()[0]?.status).toBe('cancelled');
        manager.retry(id);
        await until(() => manager.snapshot()[0]?.status === 'completed');
        expect(runs).toBe(2);
    });

    test('drains excess workers before starting more after a limit reduction', async () => {
        const manager = new DownloadManager(3);
        const gates = Array.from({ length: 7 }, deferred);
        const started: number[] = [];
        gates.forEach((gate, index) => {
            manager.enqueue(
                spec(String(index), () => {
                    started.push(index);
                    return gate.promise;
                })
            );
        });
        manager.setConcurrency(1);
        expect(started).toEqual([0, 1, 2]);
        gates[0]!.resolve();
        gates[1]!.resolve();
        await until(() => manager.snapshot()[1]?.status === 'completed');
        expect(started).toEqual([0, 1, 2]);
        gates[2]!.resolve();
        await until(() => started.length === 4);
        gates.forEach((gate) => gate.resolve());
        await until(() => manager.snapshot().every((job) => job.status === 'completed'));
    });

    test('does not overlap a retry with its cancelled worker', async () => {
        const manager = new DownloadManager(2);
        const gate = deferred();
        let runs = 0;
        const id = manager.enqueue(
            spec('retry', async () => {
                if (++runs === 1) await gate.promise;
            })
        )!;
        manager.cancel(id);
        manager.retry(id);
        expect(runs).toBe(1);
        gate.resolve();
        await until(() => manager.snapshot()[0]?.status === 'completed');
        expect(runs).toBe(2);
    });

    test('resolves only the requested job and handles removal, late waiters and retries', async () => {
        const manager = new DownloadManager(1);
        const gate = deferred();
        const a = manager.enqueue(spec('a', () => gate.promise))!;
        const b = manager.enqueue(spec('b', async () => undefined))!;
        const c = manager.enqueue(spec('c', async () => undefined))!;
        const first = manager.waitForCompletion(a);
        const second = manager.waitForCompletion(a);
        const cancelled = manager.waitForCompletion(b);
        const removed = manager.waitForCompletion(c);
        manager.remove(c);
        manager.cancel(b);
        manager.retry(b);
        expect((await cancelled)?.status).toBe('cancelled');
        expect((await removed)?.status).toBe('cancelled');
        expect(await manager.waitForCompletion(c)).toBeUndefined();
        const retried = manager.waitForCompletion(b);
        gate.resolve();
        expect(await first).toMatchObject({ id: a, status: 'completed' });
        expect(await second).toBe(await first);
        expect(await manager.waitForCompletion(a)).toBe(await first);
        expect(await retried).toMatchObject({ id: b, status: 'completed' });
    });

    test('a job fails when every track failed and is partial when some did', async () => {
        const manager = new DownloadManager(2);
        manager.enqueue(spec('partial', async () => ({ total: 3, failed: 1, firstError: 'nope' })));
        manager.enqueue(spec('all', async () => ({ total: 2, failed: 2, firstError: 'nope' })));
        manager.enqueue(
            spec('throws', async () => {
                throw new Error('boom');
            })
        );
        await until(() => manager.snapshot().every((job) => job.status !== 'running'));
        expect(manager.snapshot().map((job) => [job.status, job.error])).toEqual([
            ['partial', null],
            ['failed', 'nope'],
            ['failed', expect.any(String)],
        ]);
        manager.clearFinished();
        expect(manager.snapshot()).toEqual([]);
    });
});
