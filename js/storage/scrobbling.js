import { readBoolStorage, writeBoolStorage, readStringStorage } from './storageAccess.js';

function createScrobbleSettings({ enabledKey, tokenKey = null, customUrlKey = null, loveOnLikeKey = null }) {
    const settings = {
        ENABLED_KEY: enabledKey,
        isEnabled() {
            return readBoolStorage(this.ENABLED_KEY, false);
        },
        setEnabled(enabled) {
            writeBoolStorage(this.ENABLED_KEY, enabled);
        },
    };

    if (tokenKey) {
        settings.TOKEN_KEY = tokenKey;
        settings.getToken = function () {
            return readStringStorage(this.TOKEN_KEY, '');
        };
        settings.setToken = function (token) {
            localStorage.setItem(this.TOKEN_KEY, token);
        };
    }

    if (customUrlKey) {
        settings.CUSTOM_URL_KEY = customUrlKey;
        settings.getCustomUrl = function () {
            return readStringStorage(this.CUSTOM_URL_KEY, '');
        };
        settings.setCustomUrl = function (url) {
            localStorage.setItem(this.CUSTOM_URL_KEY, url);
        };
    }

    if (loveOnLikeKey) {
        settings.LOVE_ON_LIKE_KEY = loveOnLikeKey;
        settings.shouldLoveOnLike = function () {
            return readBoolStorage(this.LOVE_ON_LIKE_KEY, false);
        };
        settings.setLoveOnLike = function (enabled) {
            writeBoolStorage(this.LOVE_ON_LIKE_KEY, enabled);
        };
    }

    return settings;
}

// Simple obfuscation to avoid clear-text storage of sensitive data
function encodeSensitiveData(text) {
    if (!text) return '';
    const encoded = btoa(text.split('').reverse().join(''));
    return encoded;
}

function decodeSensitiveData(encoded) {
    if (!encoded) return '';
    try {
        return atob(encoded).split('').reverse().join('');
    } catch {
        return '';
    }
}

export const lastFMStorage = {
    STORAGE_KEY: 'lastfm-enabled',
    LOVE_ON_LIKE_KEY: 'lastfm-love-on-like',
    SCROBBLE_PERCENTAGE_KEY: 'lastfm-scrobble-percentage',
    CUSTOM_API_KEY: 'lastfm-custom-api-key',
    CUSTOM_API_SECRET: 'lastfm-custom-api-secret',
    USE_CUSTOM_CREDENTIALS_KEY: 'lastfm-use-custom-credentials',

    isEnabled() {
        try {
            return localStorage.getItem(this.STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    },

    setEnabled(enabled) {
        localStorage.setItem(this.STORAGE_KEY, enabled ? 'true' : 'false');
    },

    shouldLoveOnLike() {
        try {
            return localStorage.getItem(this.LOVE_ON_LIKE_KEY) === 'true';
        } catch {
            return false;
        }
    },

    setLoveOnLike(enabled) {
        localStorage.setItem(this.LOVE_ON_LIKE_KEY, enabled ? 'true' : 'false');
    },

    getScrobblePercentage() {
        try {
            const value = localStorage.getItem(this.SCROBBLE_PERCENTAGE_KEY);
            return value ? parseInt(value, 10) : 75;
        } catch {
            return 75;
        }
    },

    setScrobblePercentage(percentage) {
        const parsed = parseInt(percentage, 10);
        const validPercentage = Math.max(1, Math.min(100, isNaN(parsed) ? 75 : parsed));
        localStorage.setItem(this.SCROBBLE_PERCENTAGE_KEY, validPercentage.toString());
    },

    useCustomCredentials() {
        try {
            return localStorage.getItem(this.USE_CUSTOM_CREDENTIALS_KEY) === 'true';
        } catch {
            return false;
        }
    },

    setUseCustomCredentials(enabled) {
        localStorage.setItem(this.USE_CUSTOM_CREDENTIALS_KEY, enabled ? 'true' : 'false');
    },

    getCustomApiKey() {
        try {
            const stored = localStorage.getItem(this.CUSTOM_API_KEY);
            return decodeSensitiveData(stored) || '';
        } catch {
            return '';
        }
    },

    setCustomApiKey(key) {
        localStorage.setItem(this.CUSTOM_API_KEY, encodeSensitiveData(key));
    },

    getCustomApiSecret() {
        try {
            const stored = localStorage.getItem(this.CUSTOM_API_SECRET);
            return decodeSensitiveData(stored) || '';
        } catch {
            return '';
        }
    },

    setCustomApiSecret(secret) {
        localStorage.setItem(this.CUSTOM_API_SECRET, encodeSensitiveData(secret));
    },

    clearCustomCredentials() {
        localStorage.removeItem(this.CUSTOM_API_KEY);
        localStorage.removeItem(this.CUSTOM_API_SECRET);
        localStorage.removeItem(this.USE_CUSTOM_CREDENTIALS_KEY);
    },
};

export const sonosphereSettings = createScrobbleSettings({
    enabledKey: 'sonosphere-enabled',
    loveOnLikeKey: 'sonosphere-love-on-like',
});

export const listenBrainzSettings = createScrobbleSettings({
    enabledKey: 'listenbrainz-enabled',
    tokenKey: 'listenbrainz-token',
    customUrlKey: 'listenbrainz-custom-url',
    loveOnLikeKey: 'listenbrainz-love-on-like',
});

export const malojaSettings = createScrobbleSettings({
    enabledKey: 'maloja-enabled',
    tokenKey: 'maloja-token',
    customUrlKey: 'maloja-custom-url',
});

export const libreFmSettings = createScrobbleSettings({
    enabledKey: 'librefm-enabled',
    loveOnLikeKey: 'librefm-love-on-like',
});
