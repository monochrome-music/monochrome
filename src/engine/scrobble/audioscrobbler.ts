import type { Track } from '../types';
import { getSetting, resetSetting, setSetting, type SettingDef } from '../storage/settings';
import { md5 } from './md5';
import { scrobbleArtist, trackFields, type ArtistMode } from './metadata';
import type { ScrobbleSession } from './settings';
import type { Scrobbler } from './types';

export type AudioscrobblerId = 'lastfm' | 'librefm' | 'sonosphere';

export interface ApiCredentials {
    apiKey: string;
    apiSecret: string;
}

interface AudioscrobblerConfig {
    id: AudioscrobblerId;
    name: string;
    apiUrl: string;
    authUrl: string;
    authAttempts: number;
    artistMode: ArtistMode;
    credentials: () => ApiCredentials;
    enabled: SettingDef<boolean>;
    loveOnLike: SettingDef<boolean>;
    session: SettingDef<ScrobbleSession | null>;
}

interface AuthRequest {
    token: string;
    url: string;
}

export class ScrobbleApiError extends Error {
    readonly code: number | null;

    constructor(message: string, code: number | null = null) {
        super(message);
        this.name = 'ScrobbleApiError';
        this.code = code;
    }
}

export const ensureOk = async (response: Response, label: string): Promise<void> => {
    if (!response.ok)
        throw new ScrobbleApiError(`${label} ${response.status}: ${await response.text()}`, response.status);
};

type Params = Record<string, string | number>;

interface ApiResponse {
    error?: number;
    message?: string;
    token?: string;
    session?: ScrobbleSession;
}

export const signParams = (params: Params, secret: string): string =>
    md5(
        Object.keys(params)
            .filter((key) => key !== 'format' && key !== 'callback')
            .sort()
            .map((key) => `${key}${params[key]}`)
            .join('') + secret
    );

export class Audioscrobbler implements Scrobbler {
    readonly id: AudioscrobblerId;
    readonly name: string;
    readonly config: AudioscrobblerConfig;

    constructor(config: AudioscrobblerConfig) {
        this.config = config;
        this.id = config.id;
        this.name = config.name;
    }

    session(): ScrobbleSession | null {
        return getSetting(this.config.session);
    }

    isConnected(): boolean {
        return !!this.session()?.key;
    }

    isActive(): boolean {
        return this.isConnected() && getSetting(this.config.enabled);
    }

    lovesOnLike(): boolean {
        return getSetting(this.config.loveOnLike);
    }

    disconnect(): void {
        resetSetting(this.config.session);
    }

    async requestAuth(): Promise<AuthRequest> {
        const { token } = await this.call('auth.getToken');
        if (!token) throw new ScrobbleApiError(`${this.name} did not return a token`);
        const { apiKey } = this.config.credentials();
        const query = new URLSearchParams({ api_key: apiKey, token });
        return { token, url: `${this.config.authUrl}?${query}` };
    }

    completeAuth(token: string): Promise<ScrobbleSession> {
        return this.startSession('auth.getSession', { token });
    }

    loginWithPassword(username: string, password: string): Promise<ScrobbleSession> {
        return this.startSession('auth.getMobileSession', { username, password });
    }

    async nowPlaying(track: Track): Promise<void> {
        if (!this.isActive()) return;
        await this.call('track.updateNowPlaying', this.trackParams(track), true);
    }

    async scrobble(track: Track, timestamp: number): Promise<void> {
        if (!this.isActive()) return;
        await this.call('track.scrobble', { ...this.trackParams(track), timestamp }, true);
    }

    async love(track: Track): Promise<void> {
        if (!this.isActive()) return;
        await this.call(
            'track.love',
            { artist: scrobbleArtist(track, this.config.artistMode), track: track.title },
            true
        );
    }

    private trackParams(track: Track): Params {
        return { artist: scrobbleArtist(track, this.config.artistMode), track: track.title, ...trackFields(track) };
    }

    private async startSession(method: string, params: Params): Promise<ScrobbleSession> {
        const { session } = await this.call(method, params);
        if (!session?.key) throw new ScrobbleApiError('No session returned');
        setSetting(this.config.session, session);
        setSetting(this.config.enabled, true);
        return session;
    }

    private async call(method: string, params: Params = {}, authenticated = false): Promise<ApiResponse> {
        const { apiKey, apiSecret } = this.config.credentials();
        const signed: Params = { method, api_key: apiKey, ...params };
        const sessionKey = this.session()?.key;
        if (authenticated && sessionKey) signed.sk = sessionKey;
        const body = new URLSearchParams();
        for (const [key, value] of Object.entries(signed)) body.set(key, String(value));
        body.set('api_sig', signParams(signed, apiSecret));
        body.set('format', 'json');
        const response = await fetch(this.config.apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body,
        });
        const data = (await response.json()) as ApiResponse;
        if (data.error) throw new ScrobbleApiError(data.message || `${this.name} API error`, data.error);
        return data;
    }
}
