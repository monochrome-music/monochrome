import { describe, expect, it } from 'vitest';
import { AnalysisCache } from './cache';

let seq = 0;
const freshCache = (maxEntries?: number) => new AnalysisCache(`segue-test-${++seq}`, maxEntries);

describe('AnalysisCache', () => {
    it('round-trips analysis bytes through IndexedDB', async () => {
        const cache = freshCache();
        await cache.put('t1', 3, new Uint8Array([1, 2, 3]), { bpm: 124, duration: 200 });
        cache.forgetMemory();
        const hit = await cache.get('t1', 3);
        expect(Array.from(hit!.bytes)).toEqual([1, 2, 3]);
        expect(hit!.summary).toEqual({ bpm: 124, duration: 200 });
    });

    it('keys entries by analysis version', async () => {
        const cache = freshCache();
        await cache.put('t1', 3, new Uint8Array([1]), null);
        cache.forgetMemory();
        expect(await cache.get('t1', 4)).toBeNull();
        expect(await cache.get('t2', 3)).toBeNull();
    });

    it('stores a copy so callers can transfer their buffer', async () => {
        const cache = freshCache();
        const bytes = new Uint8Array([7, 8]);
        await cache.put('t1', 1, bytes, null);
        bytes.fill(0);
        expect(Array.from((await cache.get('t1', 1))!.bytes)).toEqual([7, 8]);
    });

    it('prunes the oldest entries beyond the limit', async () => {
        const cache = freshCache(3);
        for (let i = 0; i < 5; i++) await cache.put(`t${i}`, 1, new Uint8Array([i]), null);
        await cache.prune();
        expect(await cache.count()).toBe(3);
        cache.forgetMemory();
        expect(await cache.get('t0', 1)).toBeNull();
        expect(await cache.get('t4', 1)).not.toBeNull();
    });
});
