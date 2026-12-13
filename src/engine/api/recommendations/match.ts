import type { Album, Track } from '../../types';
import { cleanString } from '@/lib/text';
import { PersistentCache } from '../cache';
import { scoreTrackCandidate } from '../normalize';
import { searchAlbums, searchTracks } from '../search';
import type { DzAlbum, DzTrack } from './deezer';

const MATCH_THRESHOLD = 140;
const MATCH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MATCH_MAX = 800;

const matches = new PersistentCache<Track | Album | null>('dz-match-cache-v3', MATCH_TTL_MS, MATCH_MAX);

const searchMatchTrack = async (track: DzTrack): Promise<Track | null> => {
    const title = track.title_short || track.title;
    const artist = track.artist?.name || '';
    if (!title || !artist) return null;
    const candidates = await searchTracks(`${artist} ${title}`, { limit: 5 });
    const target = { title, artist, duration: track.duration ?? null, isrc: track.isrc ?? null };
    let best: Track | null = null;
    let bestScore = 0;
    for (const candidate of candidates) {
        if (candidate.unavailable) continue;
        const score = scoreTrackCandidate(candidate, target) + (candidate.album?.title ? 1 : 0);
        if (score > bestScore) {
            best = candidate;
            bestScore = score;
        }
    }
    return bestScore >= MATCH_THRESHOLD ? best : null;
};

const searchMatchAlbum = async (album: DzAlbum, artistName: string): Promise<Album | null> => {
    const candidates = await searchAlbums(`${artistName} ${album.title}`, { limit: 5 });
    const wantTitle = cleanString(album.title);
    const wantArtist = cleanString(artistName);
    const artistOk = (a: Album) =>
        [a.artist, ...a.artists].some((x) => {
            const name = cleanString(x.name);
            return !!name && (name === wantArtist || name.includes(wantArtist) || wantArtist.includes(name));
        });
    const items = candidates.filter(artistOk);
    return (
        items.find((a) => cleanString(a.title) === wantTitle) ??
        items.find((a) => {
            const title = cleanString(a.title);
            return !!title && (title.includes(wantTitle) || wantTitle.includes(title));
        }) ??
        null
    );
};

export const matchDzTrack = async (track: DzTrack): Promise<Track | null> =>
    (await matches.wrap(`t${track.id}`, () => searchMatchTrack(track))) as Track | null;

export const matchDzAlbum = async (album: DzAlbum, artistName: string): Promise<Album | null> =>
    (await matches.wrap(`a${album.id}`, () => searchMatchAlbum(album, artistName))) as Album | null;
