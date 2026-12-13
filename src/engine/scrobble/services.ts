import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { Audioscrobbler, type ApiCredentials } from './audioscrobbler';
import { ListenBrainzScrobbler } from './listenbrainz';
import { MalojaScrobbler } from './maloja';
import { SESSIONS } from './settings';
import type { Scrobbler } from './types';

const LASTFM_DEFAULTS: ApiCredentials = {
    apiKey: '85214f5abbc730e78770f27784b9bdf7',
    apiSecret: '2c2c37fd86739191860db810dd063292',
};

const lastfmCredentials = (): ApiCredentials => {
    if (!getSetting(SETTINGS.lastfmCustomCredentials)) return LASTFM_DEFAULTS;
    return {
        apiKey: getSetting(SETTINGS.lastfmCustomApiKey) || LASTFM_DEFAULTS.apiKey,
        apiSecret: getSetting(SETTINGS.lastfmCustomApiSecret) || LASTFM_DEFAULTS.apiSecret,
    };
};

export const lastfm = new Audioscrobbler({
    id: 'lastfm',
    name: 'Last.fm',
    apiUrl: 'https://ws.audioscrobbler.com/2.0/',
    authUrl: 'https://www.last.fm/api/auth/',
    authAttempts: 5,
    artistMode: 'full',
    credentials: lastfmCredentials,
    enabled: SETTINGS.lastfm,
    loveOnLike: SETTINGS.lastfmLoveOnLike,
    session: SESSIONS.lastfm,
});

const librefm = new Audioscrobbler({
    id: 'librefm',
    name: 'Libre.fm',
    apiUrl: 'https://libre.fm/2.0/',
    authUrl: 'https://libre.fm/api/auth/',
    authAttempts: 30,
    artistMode: 'strict',
    credentials: () => ({ apiKey: 'monochrome_music_app', apiSecret: 'monochrome_music_secret_2024' }),
    enabled: SETTINGS.librefm,
    loveOnLike: SETTINGS.librefmLoveOnLike,
    session: SESSIONS.librefm,
});

const sonosphere = new Audioscrobbler({
    id: 'sonosphere',
    name: 'Sonosphere',
    apiUrl: 'https://sonosphere.fm/2.0/',
    authUrl: 'https://sonosphere.fm/api/auth',
    authAttempts: 60,
    artistMode: 'strict',
    credentials: () => ({ apiKey: 'a400b71e205c5820fb0ba32e3b3ba880', apiSecret: '4f28c9d33bad60c398a997d67842efcc' }),
    enabled: SETTINGS.sonosphere,
    loveOnLike: SETTINGS.sonosphereLoveOnLike,
    session: SESSIONS.sonosphere,
});

export const listenbrainz = new ListenBrainzScrobbler();

export const maloja = new MalojaScrobbler();

export const AUDIOSCROBBLERS = { lastfm, librefm, sonosphere } as const;

export const SCROBBLERS: readonly Scrobbler[] = [sonosphere, lastfm, listenbrainz, maloja, librefm];
