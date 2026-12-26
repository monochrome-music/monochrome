// js/lastfm.js
import { lastFMStorage } from './storage.js';
import { AudioscrobblerClient } from './scrobblers/scrobblerBase.js';

/** Identifies the app to Last.fm. It is visible to every browser and is not a secret. */
export const LASTFM_API_KEY = '85214f5abbc730e78770f27784b9bdf7'; // public credential: identifies the app, see SECURITY.md

export class LastFMScrobbler extends AudioscrobblerClient {
    constructor() {
        const defaultApiSecret = '2c2c37fd86739191860db810dd063292'; // public credential: identifies the app, see SECURITY.md
        super({
            name: 'Last.fm',
            apiKey: LASTFM_API_KEY,
            apiSecret: defaultApiSecret,
            apiUrl: 'https://ws.audioscrobbler.com/2.0/',
            authUrl: 'https://www.last.fm/api/auth/',
            storagePrefix: 'lastfm',
            settings: lastFMStorage,
            stripFeaturedArtists: false,
        });
        this.DEFAULT_API_KEY = LASTFM_API_KEY;
        this.DEFAULT_API_SECRET = defaultApiSecret;
        this.loadCredentials();
    }

    loadCredentials() {
        if (lastFMStorage.useCustomCredentials()) {
            this.API_KEY = lastFMStorage.getCustomApiKey() || this.DEFAULT_API_KEY;
            this.API_SECRET = lastFMStorage.getCustomApiSecret() || this.DEFAULT_API_SECRET;
        } else {
            this.API_KEY = this.DEFAULT_API_KEY;
            this.API_SECRET = this.DEFAULT_API_SECRET;
        }
    }

    reloadCredentials() {
        this.loadCredentials();
    }

    async authenticateWithCredentials(username, password) {
        try {
            const data = await this.makeRequest('auth.getMobileSession', { username, password });
            if (data.session) {
                this.saveSession(data.session.key, data.session.name);
                return {
                    success: true,
                    username: data.session.name,
                };
            }
            throw new Error('No session returned');
        } catch (error) {
            console.error('Mobile authentication failed:', error);
            throw error;
        }
    }
}
