import { isAbortError, runPool } from '@/lib/async';
import { preferExplicit } from '@/lib/track-version';
import type { AlbumPage, ArtistPage, Copyright, Track } from '../types';
import { PersistentCache, RequestDeduper } from './cache';
import { cachedTrack, pageCache, rememberAlbum, rememberArtist, rememberTrack } from './entities';
import { catalogJson, type RequestOptions } from './http';
import { normalizeAlbum, normalizeArtist, normalizeTrack, scoreTrackCandidate, type MatchTarget } from './normalize';
import type { RawArtistPage, RawRelease, RawTrack } from './raw';
import { searchTracks } from './search';

interface ReleaseInfo {
    label: string;
    copyright: string;
    copyrights: Copyright[];
}

const RELEASE_INFO_TTL = 30 * 24 * 3600 * 1000;
const MATCH_THRESHOLD = 85;
const SAMPLE_TRACK_COUNT = 10;

const releaseInfo = new PersistentCache<ReleaseInfo>('release-info-cache-v2', RELEASE_INFO_TTL, 3000);
const deduper = new RequestDeduper();
const resolved = new Map<string, Track | null>();

export const clearCatalogCache = (): void => {
    releaseInfo.clear();
    resolved.clear();
};

const enc = encodeURIComponent;

const infoFromRelease = (raw: RawRelease): ReleaseInfo => {
    const copyrights = (raw.copyrights ?? []).flatMap((c) => (c?.text ? [{ text: c.text }] : []));
    return { label: raw.label || '', copyright: copyrights[0]?.text || '', copyrights };
};

const withReleaseInfo = (track: Track, info: ReleaseInfo | undefined): Track => {
    if (!info || !track.album) return track;
    return {
        ...track,
        copyrights: track.copyrights.length ? track.copyrights : info.copyrights,
        album: {
            ...track.album,
            label: track.album.label || info.label || null,
            copyright: track.album.copyright || info.copyright || null,
        },
    };
};

const trackFromRelease = (raw: RawTrack, release: RawRelease, id: string): Track =>
    normalizeTrack({
        ...raw,
        releaseId: release.releaseId || id,
        albumTitle: raw.albumTitle || release.title,
        releaseDate: raw.releaseDate || release.releaseDate,
        artwork: raw.artwork || release.artwork,
    });

export const getTrack = async (id: string, options: RequestOptions = {}): Promise<Track> => {
    const cached = cachedTrack(id);
    if (cached) return cached;
    return deduper.run(
        `track:${id}`,
        async (signal) => {
            const track = normalizeTrack(await catalogJson<RawTrack>(`/tracks/${enc(id)}`, { signal }));
            rememberTrack(track);
            return track;
        },
        options.signal
    );
};

export const getAlbum = async (id: string, options: RequestOptions = {}): Promise<AlbumPage> => {
    const cached = pageCache.albums.get(id);
    if (cached) return cached;
    return deduper.run(
        `album:${id}`,
        async (signal) => {
            const raw = await catalogJson<RawRelease>(`/releases/${enc(id)}`, { signal });
            const info = infoFromRelease(raw);
            releaseInfo.set(id, info);
            const album = normalizeAlbum(raw);
            const tracks = (raw.tracks ?? []).map((t) => withReleaseInfo(trackFromRelease(t, raw, id), info));
            rememberAlbum(album);
            tracks.forEach(rememberTrack);
            const page = { album, tracks };
            pageCache.albums.set(id, page);
            return page;
        },
        options.signal
    );
};

export const getArtist = async (id: string, options: RequestOptions = {}): Promise<ArtistPage> => {
    const cached = pageCache.artists.get(id);
    if (cached) return cached;
    return deduper.run(
        `artist:${id}`,
        async (signal) => {
            const raw = await catalogJson<RawArtistPage>(`/artists/${enc(id)}`, { signal });
            const releases = [...(raw.albums ?? []), ...(raw.singles ?? []), ...(raw.compilations ?? [])];
            const infoById = new Map(releases.map((r) => [r.releaseId || r.id || '', infoFromRelease(r)]));
            const merge = (track: Track) => withReleaseInfo(track, infoById.get(track.album?.id ?? ''));
            let topTracks = (raw.topTracks ?? []).map(normalizeTrack).map(merge);
            if (!topTracks.length) {
                topTracks = [...(raw.albums ?? []), ...(raw.singles ?? [])]
                    .flatMap((release) => (release.tracks ?? []).map((t) => trackFromRelease(t, release, '')))
                    .slice(0, SAMPLE_TRACK_COUNT)
                    .map(merge);
            }
            const artist = normalizeArtist(raw);
            rememberArtist(artist);
            topTracks.forEach(rememberTrack);
            const page: ArtistPage = {
                artist,
                topTracks,
                albums: (raw.albums ?? []).map(normalizeAlbum),
                eps: (raw.singles ?? []).map(normalizeAlbum),
                compilations: (raw.compilations ?? []).map(normalizeAlbum),
                latestRelease: raw.latestRelease ? normalizeAlbum(raw.latestRelease) : null,
            };
            if (raw.partial) page.partial = true;
            else pageCache.artists.set(id, page);
            return page;
        },
        options.signal
    );
};

const getReleaseInfo = async (id: string, options: RequestOptions = {}): Promise<ReleaseInfo> => {
    const cached = releaseInfo.get(id);
    if (cached) return cached;
    const page = pageCache.albums.get(id);
    if (page) {
        const info = {
            label: page.album.label || '',
            copyright: page.album.copyright || '',
            copyrights: page.album.copyrights,
        };
        releaseInfo.set(id, info);
        return info;
    }
    return deduper.run(
        `release-info:${id}`,
        async (signal) => {
            const info = infoFromRelease(await catalogJson<RawRelease>(`/releases/${enc(id)}`, { signal }));
            releaseInfo.set(id, info);
            return info;
        },
        options.signal
    );
};

const needsReleaseInfo = (track: Track): boolean =>
    track.source.type === 'catalog' && !!track.album?.id && !track.album.label && !track.album.copyright;

export const withLabels = async (tracks: Track[], options: RequestOptions = {}): Promise<Track[]> => {
    const ids = [...new Set(tracks.filter(needsReleaseInfo).map((t) => t.album?.id ?? ''))];
    if (!ids.length) return tracks;
    const infos = new Map<string, ReleaseInfo>();
    await runPool(ids, 4, async (id) => {
        try {
            infos.set(id, await getReleaseInfo(id, options));
        } catch (error) {
            if (isAbortError(error)) throw error;
        }
    });
    return tracks.map((track) => withReleaseInfo(track, infos.get(track.album?.id ?? '')));
};

export const matchCatalogTrack = async (target: MatchTarget, options: RequestOptions = {}): Promise<Track | null> => {
    const key = `${target.isrc || ''}|${target.artist || ''}|${target.title}|${target.explicit ?? ''}`.toLowerCase();
    if (resolved.has(key)) return resolved.get(key) ?? null;
    const query = [target.artist, target.title].filter(Boolean).join(' ');
    const candidates = await searchTracks(query, { ...options, limit: 6 });
    const eligible = candidates.filter(
        (candidate) => !candidate.unavailable && scoreTrackCandidate(candidate, target) > 0
    );
    let best: Track | null = null;
    let bestScore = 0;
    for (const candidate of preferExplicit(eligible, target.explicit)) {
        const score = scoreTrackCandidate(candidate, target);
        if (score > bestScore) {
            best = candidate;
            bestScore = score;
        }
    }
    const match = bestScore >= MATCH_THRESHOLD ? best : null;
    resolved.set(key, match);
    return match;
};
