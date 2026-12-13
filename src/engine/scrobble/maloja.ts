import type { Track } from '../types';
import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { ensureOk } from './audioscrobbler';
import { scrobbleArtist } from './metadata';
import type { Scrobbler } from './types';

const apiUrl = (): string => getSetting(SETTINGS.malojaCustomUrl).replace(/\/$/, '');

const post = (url: string, body: URLSearchParams): Promise<Response> =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });

export class MalojaScrobbler implements Scrobbler {
    readonly id = 'maloja';
    readonly name = 'Maloja';

    isActive(): boolean {
        return getSetting(SETTINGS.maloja) && !!getSetting(SETTINGS.malojaToken) && !!apiUrl();
    }

    lovesOnLike(): boolean {
        return false;
    }

    async nowPlaying(): Promise<void> {}

    async love(): Promise<void> {}

    async scrobble(track: Track, timestamp: number): Promise<void> {
        if (!this.isActive()) return;
        const body = new URLSearchParams({
            artist: scrobbleArtist(track, 'strict'),
            title: track.title,
            key: getSetting(SETTINGS.malojaToken),
        });
        if (track.album?.title) body.set('album', track.album.title);
        if (track.duration) body.set('duration', String(Math.floor(track.duration)));
        if (track.trackNumber) body.set('track_number', String(track.trackNumber));
        body.set('time', String(timestamp));
        let response = await post(`${apiUrl()}/apis/mlj_1/newscrobble`, body);
        if (!response.ok) response = await post(`${apiUrl()}/apis/native/newscrobble`, body);
        await ensureOk(response, 'Maloja API error');
    }
}
