import { expect, test, describe, afterEach, vi } from 'vitest';
import { saveTracksToFavorites } from '../favorites.js';
import { db } from '../db.js';
import { syncManager } from '../accounts/pocketbase.js';

describe('saveTracksToFavorites', () => {
    afterEach(() => vi.restoreAllMocks());

    test('saves only unsaved tracks, so a bulk save never removes an existing favorite', async () => {
        vi.spyOn(db, 'isFavorite').mockImplementation(async (_type, id) => id === 1);
        const toggle = vi.spyOn(db, 'toggleFavorite').mockResolvedValue(true);
        const sync = vi.spyOn(syncManager, 'syncLibraryItem').mockResolvedValue();
        const tracks = [{ id: 1 }, { id: 2 }, { id: 3, type: 'video' }];

        expect(await saveTracksToFavorites(tracks)).toBe(2);

        expect(toggle.mock.calls).toEqual([
            ['track', tracks[1]],
            ['video', tracks[2]],
        ]);
        expect(sync.mock.calls.map((call) => [call[0], call[1].id, call[2]])).toEqual([
            ['track', 2, true],
            ['video', 3, true],
        ]);
    });
});
