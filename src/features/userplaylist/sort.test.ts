import { expect, test } from 'vitest';
import { addTracksToPlaylist, createPlaylist, getPlaylist } from '@/engine/storage/playlists';
import { decodeTrack } from '@/engine/storage/wire';
import { sortTracks } from './sort';

const track = (id: string, addedAt?: number) => decodeTrack({ id, title: id, addedAt });
const ids = (tracks: readonly { id: string }[]) => tracks.map((item) => item.id).join('');

test('recently added puts dated songs first, then undated ones from last to first', () => {
    expect(ids(sortTracks([track('a'), track('b', 5), track('c', 9), track('d')], 'recent'))).toBe('cbda');
});

test('playlists keep the date a song was added', async () => {
    const { id } = await createPlaylist('Mix', [track('a', 1)]);
    await addTracksToPlaylist(id, [track('b', 2)]);
    const tracks = (await getPlaylist(id))?.tracks ?? [];
    expect(tracks.every((item) => (item.addedAt ?? 0) > 1e12)).toBe(true);
    expect(ids(sortTracks(tracks, 'recent'))).toBe('ba');
});
