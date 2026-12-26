// js/librefm.js
import { libreFmSettings } from './storage.js';
import { AudioscrobblerClient } from './scrobblers/scrobblerBase.js';

export class LibreFmScrobbler extends AudioscrobblerClient {
    constructor({
        name = 'Libre.fm',
        apiKey = 'monochrome_music_app', // public credential: identifies the app, see SECURITY.md
        apiSecret = 'monochrome_music_secret_2024', // public credential: identifies the app, see SECURITY.md
        apiUrl = 'https://libre.fm/2.0/',
        authUrl = 'https://libre.fm/api/auth/',
        storagePrefix = 'librefm',
        settings = libreFmSettings,
    } = {}) {
        super({
            name,
            apiKey,
            apiSecret,
            apiUrl,
            authUrl,
            storagePrefix,
            settings,
            stripFeaturedArtists: true,
        });
    }

    async getAuthUrl() {
        return super.getAuthUrl({ persistPendingToken: true });
    }

    async completeAuthentication(token) {
        return super.completeAuthentication(token, { clearPendingToken: true });
    }
}
