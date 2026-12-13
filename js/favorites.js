import { db } from './db.js';
import { syncManager } from './accounts/pocketbase.js';

/**
 * Saves every track that is not a favorite yet. Tracks that already are stay saved.
 *
 * @param {object[]} tracks
 * @returns {Promise<number>} Number of tracks newly saved
 */
export async function saveTracksToFavorites(tracks) {
    let added = 0;
    for (const track of tracks) {
        const type = track.type === 'video' ? 'video' : 'track';
        if (await db.isFavorite(type, track.id)) continue;
        await db.toggleFavorite(type, track);
        await syncManager.syncLibraryItem(type, track, true);
        added++;
    }
    return added;
}
