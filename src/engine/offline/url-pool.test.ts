import { afterEach, describe, expect, it, vi } from 'vitest';
import { UrlPool } from './url-pool';

afterEach(() => vi.restoreAllMocks());

describe('UrlPool', () => {
    it('reuses an open url and shares a pending one', async () => {
        const pool = new UrlPool(2);
        const create = vi.fn(async () => 'blob:a');
        expect(await Promise.all([pool.open('a', create), pool.open('a', create)])).toEqual(['blob:a', 'blob:a']);
        await pool.open('a', create);
        expect(create).toHaveBeenCalledTimes(1);
    });

    it('retires the least recently used url past the limit', async () => {
        const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
        const pool = new UrlPool(2);
        const open = (name: string) => pool.open(name, async () => `blob:${name}`);
        await open('a');
        await open('b');
        await open('a');
        await open('c');
        expect(revoke.mock.calls).toEqual([['blob:b']]);
        expect(pool.isRetired('blob:b')).toBe(true);
        expect(pool.isRetired('blob:a')).toBe(false);
    });

    it('tries again after a failed open', async () => {
        const pool = new UrlPool(2);
        await expect(pool.open('a', () => Promise.reject(new Error('missing')))).rejects.toThrow('missing');
        expect(await pool.open('a', async () => 'blob:a')).toBe('blob:a');
    });

    it('allows a stable url to be opened again after it was dropped', async () => {
        vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
        const pool = new UrlPool(1);
        await pool.open('a', async () => 'asset:a');
        pool.drop('a');
        await pool.open('a', async () => 'asset:a');
        expect(pool.isRetired('asset:a')).toBe(false);
    });
});
