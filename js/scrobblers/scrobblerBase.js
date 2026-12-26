// js/scrobblers/scrobblerBase.js
import { lastFMStorage } from '../storage.js';

const FEATURED_ARTIST_SPLIT_RE = /\s*[&]\s*|\s+feat\.?\s+|\s+ft\.?\s+|\s+featuring\s+|\s+with\s+|\s+x\s+/i;

/**
 * Shared timer, threshold calculation, and primary artist extraction for music scrobblers.
 */
export class BaseScrobbler {
    constructor({ stripFeaturedArtists = false } = {}) {
        this.stripFeaturedArtists = stripFeaturedArtists;
        this.currentTrack = null;
        this.scrobbleTimer = null;
        this.scrobbleThreshold = 0;
        this.hasScrobbled = false;
        this.isScrobbling = false;
    }

    isActiveForScrobble() {
        return true;
    }

    _resolvePrimaryArtist(track, { stripFeaturedArtists = this.stripFeaturedArtists } = {}) {
        if (!track) return 'Unknown Artist';

        let artistName = 'Unknown Artist';
        if (track.artist?.name) {
            artistName = track.artist.name;
        } else if (typeof track.artist === 'string') {
            artistName = track.artist;
        } else if (track.artists && track.artists.length > 0) {
            const first = track.artists[0];
            artistName = typeof first === 'string' ? first : first.name || 'Unknown Artist';
        }

        if (typeof artistName !== 'string') return 'Unknown Artist';
        if (stripFeaturedArtists) {
            artistName = artistName.split(FEATURED_ARTIST_SPLIT_RE)[0].trim();
        }
        return artistName || 'Unknown Artist';
    }

    _getScrobbleArtist(track) {
        return this._resolvePrimaryArtist(track);
    }

    _prepareTrackChangeState(track) {
        this.currentTrack = track;
        if (!this.isScrobbling) {
            this.hasScrobbled = false;
        }
        this.clearScrobbleTimer();
    }

    _scheduleThresholdScrobble(track) {
        const scrobblePercentage = lastFMStorage.getScrobblePercentage() / 100;
        this.scrobbleThreshold = Math.min(track.duration * scrobblePercentage, 240);
        this.scheduleScrobble(this.scrobbleThreshold * 1000);
    }

    scheduleScrobble(delay) {
        this.clearScrobbleTimer();
        this.scrobbleTimer = setTimeout(async () => {
            await this.scrobbleCurrentTrack();
        }, delay);
    }

    /** Submits the current track once. `submit` receives the track and the time in seconds. */
    async _scrobbleOnce(submit) {
        if (!this.currentTrack || this.hasScrobbled) return;
        this.isScrobbling = true;
        try {
            await submit(this.currentTrack, Math.floor(Date.now() / 1000));
            this.hasScrobbled = true;
        } finally {
            this.isScrobbling = false;
        }
    }

    clearScrobbleTimer() {
        if (this.scrobbleTimer) {
            clearTimeout(this.scrobbleTimer);
            this.scrobbleTimer = null;
        }
    }

    async onTrackChange(track) {
        await this.updateNowPlaying(track);
    }

    onPlaybackStop() {
        this.clearScrobbleTimer();
    }

    disconnect() {
        this.clearScrobbleTimer();
        this.currentTrack = null;
    }
}

/**
 * Shared client for Audioscrobbler 2.0 compatible APIs (Last.fm and Libre.fm).
 */
export class AudioscrobblerClient extends BaseScrobbler {
    constructor({ name, apiKey, apiSecret, apiUrl, authUrl, storagePrefix, settings, stripFeaturedArtists = false }) {
        super({ stripFeaturedArtists });
        this.name = name;
        this.API_KEY = apiKey;
        this.API_SECRET = apiSecret;
        this.API_URL = apiUrl;
        this.AUTH_URL = authUrl;
        this.SESSION_KEY = `${storagePrefix}-session`;
        this.PENDING_TOKEN_KEY = `${storagePrefix}-pending-token`;
        this.settings = settings;

        this.sessionKey = null;
        this.username = null;
        this.loadSession();
    }

    loadSession() {
        try {
            const session = localStorage.getItem(this.SESSION_KEY);
            if (session) {
                const data = JSON.parse(session);
                this.sessionKey = data.key;
                this.username = data.name;
            }
        } catch {
            console.error(`Failed to load ${this.name} session`);
        }
    }

    saveSession(sessionKey, username) {
        this.sessionKey = sessionKey;
        this.username = username;
        localStorage.setItem(
            this.SESSION_KEY,
            JSON.stringify({
                key: sessionKey,
                name: username,
            })
        );
    }

    clearSession() {
        this.sessionKey = null;
        this.username = null;
        localStorage.removeItem(this.SESSION_KEY);
    }

    isAuthenticated() {
        return Boolean(this.sessionKey) && this.settings.isEnabled();
    }

    async generateSignature(params) {
        const filteredParams = { ...params };
        delete filteredParams.format;
        delete filteredParams.callback;

        const sortedKeys = Object.keys(filteredParams).sort();
        const signatureString = sortedKeys.map((key) => `${key}${filteredParams[key]}`).join('') + this.API_SECRET;

        try {
            const { default: md5 } = await import('../md5.js');
            return md5(signatureString);
        } catch (error) {
            console.error('MD5 library not available', error);
            throw new Error(`MD5 library required for ${this.name}`);
        }
    }

    async makeRequest(method, params = {}, requiresAuth = false) {
        const requestParams = {
            method,
            api_key: this.API_KEY,
            ...params,
        };

        if (requiresAuth && this.sessionKey) {
            requestParams.sk = this.sessionKey;
        }

        const signature = await this.generateSignature(requestParams);
        const formData = new URLSearchParams({
            ...requestParams,
            api_sig: signature,
            format: 'json',
        });

        try {
            const response = await fetch(this.API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: formData,
            });

            const data = await response.json();
            if (data.error) {
                throw new Error(data.message || `${this.name} API error`);
            }
            return data;
        } catch (error) {
            console.error(`${this.name} API request failed:`, error);
            throw error;
        }
    }

    async getAuthUrl({ persistPendingToken = false } = {}) {
        try {
            const data = await this.makeRequest('auth.getToken');
            const token = data.token;
            if (persistPendingToken) {
                localStorage.setItem(this.PENDING_TOKEN_KEY, token);
            }
            return {
                token,
                url: `${this.AUTH_URL}?api_key=${encodeURIComponent(this.API_KEY)}&token=${encodeURIComponent(token)}`,
            };
        } catch (error) {
            console.error('Failed to get auth URL:', error);
            throw error;
        }
    }

    async completeAuthentication(token, { clearPendingToken = false } = {}) {
        try {
            const data = await this.makeRequest('auth.getSession', { token });
            if (data.session) {
                this.saveSession(data.session.key, data.session.name);
                if (clearPendingToken) {
                    localStorage.removeItem(this.PENDING_TOKEN_KEY);
                }
                return {
                    success: true,
                    username: data.session.name,
                };
            }
            throw new Error('No session returned');
        } catch (error) {
            console.error('Authentication failed:', error);
            throw error;
        }
    }

    _buildTrackParams(track, timestamp = null) {
        const scrobbleTitle = track.cleanTitle || track.title;
        const params = {
            artist: this._getScrobbleArtist(track),
            track: scrobbleTitle,
        };
        if (timestamp !== null) {
            params.timestamp = timestamp;
        }
        if (track.album?.title) {
            params.album = track.album.title;
        }
        if (track.duration) {
            params.duration = Math.floor(track.duration);
        }
        if (track.trackNumber) {
            params.trackNumber = track.trackNumber;
        }
        return { params, scrobbleTitle };
    }

    async updateNowPlaying(track) {
        if (!this.isAuthenticated()) return;

        this._prepareTrackChangeState(track);
        try {
            const { params, scrobbleTitle } = this._buildTrackParams(track);
            await this.makeRequest('track.updateNowPlaying', params, true);
            console.log(`[${this.name}] Now playing updated:`, scrobbleTitle);
            this._scheduleThresholdScrobble(track);
        } catch (error) {
            console.error(`[${this.name}] Failed to update now playing:`, error);
        }
    }

    async scrobbleCurrentTrack() {
        if (!this.isAuthenticated()) return;

        try {
            await this._scrobbleOnce(async (track, timestamp) => {
                const { params, scrobbleTitle } = this._buildTrackParams(track, timestamp);
                await this.makeRequest('track.scrobble', params, true);
                console.log(`[${this.name}] Scrobbled:`, scrobbleTitle);
            });
        } catch (error) {
            console.error(`[${this.name}] Failed to scrobble:`, error);
        }
    }

    async loveTrack(track) {
        if (!this.isAuthenticated()) return;
        try {
            await this.makeRequest(
                'track.love',
                {
                    artist: this._getScrobbleArtist(track),
                    track: track.title,
                },
                true
            );
            console.log(`[${this.name}] Loved track on ${this.name}:`, track.title);
        } catch (error) {
            console.error(`[${this.name}] Failed to love track on ${this.name}:`, error);
        }
    }

    async onTrackChange(track) {
        if (!this.isAuthenticated()) return;
        await this.updateNowPlaying(track);
    }

    disconnect() {
        this.clearSession();
        super.disconnect();
    }
}
