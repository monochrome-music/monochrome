import { expect, test, describe, vi } from 'vitest';
import { findKnownItem, findMovedItem } from '../movedItems.js';

const savedAlbum = { id: 10, title: 'Blue Hour', artist: { id: 1, name: 'Mira' } };
const pick = { type: 'album', id: 20, title: 'Night Bus', artist: { id: 2, name: 'Odd Lane' } };

describe('findKnownItem', () => {
    test('matches an ID from the URL, which is a string, to a stored numeric ID', () => {
        expect(findKnownItem('album', '10', { savedAlbums: [savedAlbum] })).toBe(savedAlbum);
    });

    test('finds an artist through a curated album when the artist was never saved', () => {
        expect(findKnownItem('artist', '2', { picks: [pick] })).toEqual({ id: 2, name: 'Odd Lane' });
    });

    test('does not treat a playlist pick with the same ID as an album', () => {
        expect(findKnownItem('album', '20', { picks: [{ ...pick, type: 'playlist' }] })).toBeNull();
    });
});

describe('findMovedItem', () => {
    const searchAlbums = (items) => ({ searchAlbums: vi.fn().mockResolvedValue({ items }) });

    test('ignores case, accents, and punctuation in the title and artist', async () => {
        const moved = { id: 99, title: 'Café: Déjà Vu!', artist: { name: 'MIRA' } };
        const known = { id: 1, title: 'Cafe Deja Vu', artist: { name: 'Mira' } };
        expect(await findMovedItem('album', known, searchAlbums([moved]))).toBe(moved);
    });

    test('rejects the same title by another artist', async () => {
        const other = { id: 99, title: 'Blue Hour', artist: { name: 'Someone Else' } };
        expect(await findMovedItem('album', savedAlbum, searchAlbums([other]))).toBeNull();
    });

    test('keeps non-Latin names distinct instead of reducing them to an empty match', async () => {
        const api = { searchArtists: vi.fn().mockResolvedValue({ items: [{ id: 5, name: '宇多田ヒカル' }] }) };
        expect(await findMovedItem('artist', { name: '米津玄師' }, api)).toBeNull();
    });

    test('does not search without an artist name', async () => {
        const api = searchAlbums([]);
        expect(await findMovedItem('album', { title: 'Blue Hour' }, api)).toBeNull();
        expect(api.searchAlbums).not.toHaveBeenCalled();
    });
});
