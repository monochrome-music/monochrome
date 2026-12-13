import type { Track } from '../types';
import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { scrobbleArtist } from './metadata';
import { ensureOk, ScrobbleApiError } from './audioscrobbler';
import type { Scrobbler } from './types';

const DEFAULT_API_URL = 'https://api.listenbrainz.org';
const MBID_CACHE_LIMIT = 500;

interface Mbids {
    recording_mbid: string;
    artist_mbids?: string[];
    release_mbid?: string;
}

interface TrackMetadata {
    artist_name: string;
    track_name: string;
    release_name?: string;
    additional_info: Record<string, string | number | string[]>;
}

type ListenType = 'playing_now' | 'single';

const mbidCache = new Map<string, Mbids>();

const remember = (id: string, mbids: Mbids): Mbids => {
    if (mbidCache.size >= MBID_CACHE_LIMIT) mbidCache.delete(mbidCache.keys().next().value as string);
    mbidCache.set(id, mbids);
    return mbids;
};

const listenBrainzApiUrl = (): string =>
    (getSetting(SETTINGS.listenbrainzCustomUrl) || DEFAULT_API_URL).replace(/\/1\/?$/, '');

const token = (): string => getSetting(SETTINGS.listenbrainzToken);

const authHeaders = (): Record<string, string> => ({ Authorization: `Token ${token()}` });

const metadataOf = (track: Track, mbids: Mbids | null): TrackMetadata => {
    const info: TrackMetadata['additional_info'] = {
        submission_client: 'Monochrome',
        submission_client_version: '1.0.0',
    };
    if (track.duration) info.duration = Math.floor(track.duration);
    if (track.trackNumber) info.track_number = track.trackNumber;
    if (mbids?.recording_mbid) info.recording_mbid = mbids.recording_mbid;
    if (mbids?.release_mbid) info.release_mbid = mbids.release_mbid;
    if (mbids?.artist_mbids) info.artist_mbids = mbids.artist_mbids;
    const metadata: TrackMetadata = {
        artist_name: scrobbleArtist(track, 'loose'),
        track_name: track.title,
        additional_info: info,
    };
    if (track.album?.title) metadata.release_name = track.album.title;
    return metadata;
};

const lookup = (track: Track, withAlbum: boolean): Promise<Response> => {
    const params = new URLSearchParams({ recording_name: track.title, artist_name: scrobbleArtist(track, 'loose') });
    if (withAlbum && track.album?.title) params.append('release_name', track.album.title);
    return fetch(`${listenBrainzApiUrl()}/1/metadata/lookup/?${params}`, { headers: authHeaders() });
};

const lookupMbids = async (track: Track): Promise<Mbids | null> => {
    const cached = mbidCache.get(track.id);
    if (cached) return cached;
    let withAlbum = true;
    let response = await lookup(track, true);
    if (!response.ok) {
        withAlbum = false;
        response = await lookup(track, false);
        if (!response.ok) return null;
    }
    const data = (await response.json()) as Partial<Mbids> | null;
    if (!data?.recording_mbid) return null;
    const mbids: Mbids = { recording_mbid: data.recording_mbid, artist_mbids: data.artist_mbids };
    if (withAlbum && data.release_mbid) mbids.release_mbid = data.release_mbid;
    return remember(track.id, mbids);
};

export class ListenBrainzScrobbler implements Scrobbler {
    readonly id = 'listenbrainz';
    readonly name = 'ListenBrainz';
    private readonly loving = new Set<string>();

    isActive(): boolean {
        return getSetting(SETTINGS.listenbrainz) && !!token();
    }

    lovesOnLike(): boolean {
        return getSetting(SETTINGS.listenbrainzLoveOnLike);
    }

    nowPlaying(track: Track): Promise<void> {
        return this.submit('playing_now', track);
    }

    scrobble(track: Track, timestamp: number): Promise<void> {
        return this.submit('single', track, timestamp);
    }

    async love(track: Track): Promise<void> {
        const key = `${track.artist.name}-${track.title}`;
        if (!track.artist.name || !track.title || !this.isActive() || this.loving.has(key)) return;
        this.loving.add(key);
        try {
            const mbid = (await lookupMbids(track))?.recording_mbid;
            if (!mbid) throw new ScrobbleApiError('Could not find a recording MBID to love');
            const response = await fetch(`${listenBrainzApiUrl()}/1/feedback/recording-feedback`, {
                method: 'POST',
                headers: { ...authHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ recording_mbid: mbid, score: 1 }),
            });
            await ensureOk(response, 'ListenBrainz feedback error');
        } finally {
            this.loving.delete(key);
        }
    }

    private async submit(type: ListenType, track: Track, timestamp?: number): Promise<void> {
        if (!this.isActive()) return;
        const mbids = await lookupMbids(track).catch(() => null);
        const listen: { track_metadata: TrackMetadata; listened_at?: number } = {
            track_metadata: metadataOf(track, mbids),
        };
        if (timestamp) listen.listened_at = timestamp;
        const response = await fetch(`${listenBrainzApiUrl()}/1/submit-listens`, {
            method: 'POST',
            headers: { ...authHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ listen_type: type, payload: [listen] }),
        });
        await ensureOk(response, 'ListenBrainz API error');
    }
}
