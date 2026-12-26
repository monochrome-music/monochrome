import { describe, expect, it } from 'vitest';
import type { Track } from '@/engine/types';
import { seedIds } from './discover';

const seed = (id: string, name: string) => ({ id, artist: { id: '', name }, artists: [] }) as unknown as Track;

describe('seedIds', () => {
    it('strips the prefix from old track ids', () => {
        expect(seedIds([seed('tracks:track:170517508891987968', 'A')], 6)).toBe('170517508891987968');
    });

    it('uses current ids first and keeps one per artist', () => {
        const seeds = [seed('tracks:track:1', 'A'), seed('tracks:track:2', 'B'), seed('x:a', 'A'), seed('x:c', 'C')];
        expect(seedIds(seeds, 6)).toBe('x:a,x:c,2');
        expect(seedIds(seeds, 2)).toBe('x:a,x:c');
    });
});
