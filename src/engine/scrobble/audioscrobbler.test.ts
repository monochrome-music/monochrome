import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { awaitAuthorization } from './auth';
import { lastfm } from './services';
import { SESSIONS } from './settings';

const respond = (body: object) => vi.fn(async () => new Response(JSON.stringify(body)));

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

describe('Last.fm audioscrobbler', () => {
    it('builds the auth url from a fresh token', async () => {
        vi.stubGlobal('fetch', respond({ token: 'tok' }));
        const { token, url } = await lastfm.requestAuth();
        expect(token).toBe('tok');
        expect(url).toBe('https://www.last.fm/api/auth/?api_key=85214f5abbc730e78770f27784b9bdf7&token=tok');
    });

    it('polls until the session is granted, then stores it under the mono key and enables scrobbling', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(new Response(JSON.stringify({ error: 14, message: 'Unauthorized token' })))
            .mockResolvedValueOnce(new Response(JSON.stringify({ session: { key: 'sk', name: 'me' } })));
        vi.stubGlobal('fetch', fetchMock);
        const session = await awaitAuthorization(lastfm, 'tok', { intervalMs: 0 });
        expect(session).toEqual({ key: 'sk', name: 'me' });
        expect(JSON.parse(localStorage.getItem('lastfm-session') ?? '')).toEqual({ key: 'sk', name: 'me' });
        expect(getSetting(SETTINGS.lastfm)).toBe(true);
        expect(lastfm.isActive()).toBe(true);
    });

    it('signs scrobbles with the session key', async () => {
        localStorage.setItem(SESSIONS.lastfm.key, JSON.stringify({ key: 'sk', name: 'me' }));
        localStorage.setItem(SETTINGS.lastfm.key, 'true');
        const fetchMock = respond({});
        vi.stubGlobal('fetch', fetchMock);
        await lastfm.scrobble(
            {
                kind: 'track',
                id: '1',
                title: 'Song',
                version: null,
                duration: 201.7,
                explicit: false,
                isrc: null,
                artist: { id: 'a', name: 'Artist' },
                artists: [],
                album: null,
                trackNumber: 3,
                discNumber: 1,
                unavailable: false,
                audioQuality: 'LOSSLESS',
                recordingId: null,
                copyrights: [],
                source: { type: 'catalog' },
            },
            1700000000
        );
        const body = new URLSearchParams(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
        expect(body.get('method')).toBe('track.scrobble');
        expect(body.get('sk')).toBe('sk');
        expect(body.get('duration')).toBe('201');
        expect(body.get('timestamp')).toBe('1700000000');
        expect(body.get('api_sig')).toMatch(/^[0-9a-f]{32}$/);
    });

    it('uses custom credentials only when enabled', async () => {
        localStorage.setItem(SETTINGS.lastfmCustomApiKey.key, SETTINGS.lastfmCustomApiKey.codec.encode('custom'));
        expect(lastfm.config.credentials().apiKey).toBe('85214f5abbc730e78770f27784b9bdf7');
        localStorage.setItem(SETTINGS.lastfmCustomCredentials.key, 'true');
        expect(lastfm.config.credentials().apiKey).toBe('custom');
    });
});
