import { describe, expect, it, vi } from 'vitest';
import type { Track } from '@/engine/types';
import { searchRecommendations } from './playFromSearch';

vi.mock('@/engine/listening/smart', () => ({ refineRecommendations: (tracks: Track[]) => [...tracks] }));

const track = (id: string) =>
    ({ id, artist: { id: `a${id}`, name: 'A' }, artists: [], album: null }) as unknown as Track;

describe('searchRecommendations', () => {
    it('drops the clicked track and duplicate recommendations', () => {
        const picked = track('1');
        expect(
            searchRecommendations(picked, [track('1'), track('2'), track('3'), track('2')]).map((t) => t.id)
        ).toEqual(['2', '3']);
    });
});
