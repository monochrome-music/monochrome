import { searchAlbums, searchArtists, searchTracks } from '@/engine/api/search';
import type { LastfmEntry } from '@/engine/scrobble/lastfm-profile';
import { i18n } from '@/i18n';
import { formatDate, formatNumber, formatTime } from '@/i18n/format';

export type LastfmKind = 'track' | 'album' | 'artist';

const query = (entry: LastfmEntry) => `${entry.name} ${entry.artist}`;

const artistPicture = async (name: string, signal?: AbortSignal): Promise<string | null> =>
    (await searchArtists(name, { limit: 3, signal }).catch(() => [])).find((artist) => artist.picture)?.picture ?? null;

const releaseCover = async (kind: LastfmKind, entry: LastfmEntry, signal?: AbortSignal): Promise<string | null> => {
    if (kind === 'track') {
        const tracks = await searchTracks(query(entry), { limit: 5, signal }).catch(() => []);
        return tracks.find((track) => track.album?.cover)?.album?.cover ?? null;
    }
    const albums = await searchAlbums(query(entry), { limit: 5, signal }).catch(() => []);
    return albums.find((album) => album.cover)?.cover ?? null;
};

export const fallbackImage = async (
    kind: LastfmKind,
    entry: LastfmEntry,
    signal?: AbortSignal
): Promise<string | null> =>
    kind === 'artist'
        ? artistPicture(entry.name, signal)
        : ((await releaseCover(kind, entry, signal)) ?? artistPicture(entry.artist, signal));

export const findCatalogTrack = async (entry: LastfmEntry) =>
    (await searchTracks(query(entry), { limit: 1 }))[0] ?? null;

export const findCatalogAlbumId = async (entry: LastfmEntry) =>
    (await searchAlbums(query(entry), { limit: 1 }))[0]?.id ?? null;

export const findCatalogArtistId = async (entry: LastfmEntry) =>
    (await searchArtists(entry.name, { limit: 1 }))[0]?.id ?? null;

export const scrobbleTime = (entry: LastfmEntry): string => {
    if (entry.nowPlaying) return i18n.t('account.profile.lastfm.nowPlaying');
    if (!entry.playedAt) return '';
    const date = new Date(entry.playedAt);
    return i18n.t('account.profile.lastfm.playedAt', {
        date: formatDate(date, {}),
        time: formatTime(date, { hour: '2-digit', minute: '2-digit' }),
    });
};

export const plays = (entry: LastfmEntry): string =>
    i18n.t('account.profile.lastfm.plays', { count: entry.playcount, formatted: formatNumber(entry.playcount) });
