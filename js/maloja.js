// js/maloja.js
import { malojaSettings } from './storage.js';
import { BaseScrobbler } from './scrobblers/scrobblerBase.js';

export class MalojaScrobbler extends BaseScrobbler {
    constructor() {
        super({ stripFeaturedArtists: true });
    }

    getApiUrl() {
        const customUrl = malojaSettings.getCustomUrl();
        return customUrl ? customUrl.replace(/\/$/, '') : '';
    }

    isEnabled() {
        return malojaSettings.isEnabled() && !!malojaSettings.getToken() && !!this.getApiUrl();
    }

    getApiKey() {
        return malojaSettings.getToken();
    }

    async submitScrobble(track, timestamp = null) {
        if (!this.isEnabled()) return;

        const apiUrl = this.getApiUrl();
        const apiKey = this.getApiKey();
        if (!apiUrl || !apiKey) return;

        const artist = this._getScrobbleArtist(track);
        const title = track.cleanTitle || track.title;

        const scrobbleData = {
            artist,
            title,
            key: apiKey,
        };
        if (track.album?.title) scrobbleData.album = track.album.title;
        if (track.duration) scrobbleData.duration = Math.floor(track.duration);
        if (track.trackNumber) scrobbleData.track_number = track.trackNumber;
        if (timestamp) scrobbleData.time = timestamp;

        try {
            let response = await fetch(`${apiUrl}/apis/mlj_1/newscrobble`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: new URLSearchParams(scrobbleData),
            });

            if (!response.ok) {
                response = await fetch(`${apiUrl}/apis/native/newscrobble`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded',
                    },
                    body: new URLSearchParams(scrobbleData),
                });
            }

            if (!response.ok) {
                const text = await response.text();
                throw new Error(`Maloja API Error ${response.status}: ${text}`);
            }

            console.log(`[Maloja] Submitted scrobble: ${title} by ${artist}`);
        } catch (error) {
            console.error('[Maloja] Submission failed:', error);
        }
    }

    async updateNowPlaying(track) {
        if (!this.isEnabled()) return;
        this._prepareTrackChangeState(track);
        // Maloja has no separate now-playing endpoint; schedule scrobble at threshold.
        this._scheduleThresholdScrobble(track);
    }

    async scrobbleCurrentTrack() {
        if (!this.isEnabled() || !this.currentTrack || this.hasScrobbled) return;

        this.isScrobbling = true;
        try {
            const timestamp = Math.floor(Date.now() / 1000);
            await this.submitScrobble(this.currentTrack, timestamp);
            this.hasScrobbled = true;
        } finally {
            this.isScrobbling = false;
        }
    }
}
