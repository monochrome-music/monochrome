import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../types';
import { ScrobbleApiError, signParams } from './audioscrobbler';
import { md5 } from './md5';
import { scrobbleArtist } from './metadata';
import { attachScrobbler, loveOnLike, scrobbleThreshold } from './session';
import type { PlaybackEventSource, Scrobbler } from './types';

const track = (overrides: Partial<Track> = {}): Track => ({
    kind: 'track',
    id: '1',
    title: 'Song',
    version: null,
    duration: 200,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'Artist' },
    artists: [{ id: 'a', name: 'Artist' }],
    album: null,
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
    ...overrides,
});

type Listeners = { [K in keyof PlaybackEventSource]: Parameters<PlaybackEventSource[K]>[0][] };

const fakeSource = () => {
    const listeners: Listeners = { onTrackStart: [], onProgress: [], onPause: [], onResume: [], onSeek: [], onEnd: [] };
    const source = Object.fromEntries(
        Object.keys(listeners).map((key) => [
            key,
            (listener: never) => {
                const list = listeners[key as keyof Listeners] as unknown[];
                list.push(listener);
                return () => list.splice(list.indexOf(listener), 1);
            },
        ])
    ) as unknown as PlaybackEventSource;
    return {
        source,
        start: (t: Track) => listeners.onTrackStart.forEach((l) => l(t)),
        pause: () => listeners.onPause.forEach((l) => l()),
        resume: () => listeners.onResume.forEach((l) => l()),
        end: () => listeners.onEnd.forEach((l) => l()),
        count: () => Object.values(listeners).reduce((n, list) => n + list.length, 0),
    };
};

const fakeScrobbler = (overrides: Partial<Scrobbler> = {}) => ({
    id: 'lastfm' as const,
    name: 'Fake',
    isActive: () => true,
    lovesOnLike: () => true,
    nowPlaying: vi.fn(async () => undefined),
    scrobble: vi.fn(async () => undefined),
    love: vi.fn(async () => undefined),
    ...overrides,
});

describe('md5', () => {
    it('matches RFC 1321 vectors and hashes UTF-8', () => {
        expect(md5('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
        expect(md5('The quick brown fox jumps over the lazy dog')).toBe('9e107d9d372bb6826bd81d3542a419d6');
        expect(md5('a'.repeat(100))).toBe('36a92cc94a9e0fa21f625f8bfb007adf');
        expect(md5('ü')).toBe('c03410a5204b21cd8229ff754688d743');
    });
});

describe('signParams', () => {
    it('sorts keys, skips format/callback and appends the secret', () => {
        const params = { method: 'auth.getToken', api_key: 'k', format: 'json', callback: 'x' };
        expect(signParams(params, 's')).toBe(md5('api_keykmethodauth.getTokens'));
    });
});

describe('scrobbleArtist', () => {
    const t = track({ artist: { id: 'a', name: 'A & B feat. C' } });
    it('keeps the full name for Last.fm and splits for others', () => {
        expect(scrobbleArtist(t)).toBe('A & B feat. C');
        expect(scrobbleArtist(t, 'strict')).toBe('A');
        expect(scrobbleArtist(track({ artist: { id: 'a', name: 'A ft.B' } }), 'loose')).toBe('A');
        expect(scrobbleArtist(track({ artist: { id: 'a', name: 'A ft.B' } }), 'strict')).toBe('A ft.B');
    });
});

describe('scrobbleThreshold', () => {
    it('uses the percentage of duration capped at four minutes', () => {
        expect(scrobbleThreshold(200, 50)).toBe(100);
        expect(scrobbleThreshold(200, 75)).toBe(150);
        expect(scrobbleThreshold(600, 75)).toBe(240);
        expect(scrobbleThreshold(0, 75)).toBe(0);
    });
});

describe('attachScrobbler', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        localStorage.clear();
    });

    it('sends now playing on start and scrobbles once at the threshold', () => {
        const fake = fakeSource();
        const service = fakeScrobbler();
        attachScrobbler(fake.source, { scrobblers: [service], percentage: () => 50, now: () => Date.now() });
        const t = track();
        fake.start(t);
        expect(service.nowPlaying).toHaveBeenCalledWith(t);
        vi.advanceTimersByTime(99_999);
        expect(service.scrobble).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(service.scrobble).toHaveBeenCalledTimes(1);
        expect(service.scrobble).toHaveBeenCalledWith(t, Math.floor(Date.now() / 1000));
        vi.advanceTimersByTime(500_000);
        expect(service.scrobble).toHaveBeenCalledTimes(1);
    });

    it('does not count paused time and re-sends now playing on resume', () => {
        const fake = fakeSource();
        const service = fakeScrobbler();
        attachScrobbler(fake.source, { scrobblers: [service], percentage: () => 50, now: () => Date.now() });
        fake.start(track());
        vi.advanceTimersByTime(60_000);
        fake.pause();
        vi.advanceTimersByTime(300_000);
        expect(service.scrobble).not.toHaveBeenCalled();
        fake.resume();
        expect(service.nowPlaying).toHaveBeenCalledTimes(2);
        vi.advanceTimersByTime(39_999);
        expect(service.scrobble).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(service.scrobble).toHaveBeenCalledTimes(1);
    });

    it('does not scrobble after resume once already scrobbled, nor after the track ends', () => {
        const fake = fakeSource();
        const service = fakeScrobbler();
        attachScrobbler(fake.source, { scrobblers: [service], percentage: () => 50, now: () => Date.now() });
        fake.start(track());
        vi.advanceTimersByTime(100_000);
        fake.pause();
        fake.resume();
        vi.advanceTimersByTime(500_000);
        expect(service.scrobble).toHaveBeenCalledTimes(1);
        fake.start(track({ id: '2', duration: 100 }));
        vi.advanceTimersByTime(10_000);
        fake.end();
        vi.advanceTimersByTime(500_000);
        expect(service.scrobble).toHaveBeenCalledTimes(1);
    });

    it('caps at 240 seconds, skips inactive services, reports errors and detaches', async () => {
        const fake = fakeSource();
        const failing = fakeScrobbler({ id: 'maloja', scrobble: vi.fn(async () => Promise.reject(new Error('x'))) });
        const inactive = fakeScrobbler({ id: 'librefm', isActive: () => false });
        const onError = vi.fn();
        const detach = attachScrobbler(fake.source, {
            scrobblers: [failing, inactive],
            percentage: () => 100,
            now: () => Date.now(),
            onError,
        });
        fake.start(track({ duration: 1000 }));
        await vi.advanceTimersByTimeAsync(240_000);
        expect(failing.scrobble).toHaveBeenCalledTimes(1);
        expect(inactive.nowPlaying).not.toHaveBeenCalled();
        expect(onError).toHaveBeenCalledWith('maloja', expect.any(Error));
        detach();
        expect(fake.count()).toBe(0);
    });
});

describe('scrobbles that failed to send', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        localStorage.clear();
    });

    const playOne = async (scrobble: Scrobbler['scrobble']) => {
        const fake = fakeSource();
        const service = fakeScrobbler({ scrobble });
        const detach = attachScrobbler(fake.source, { scrobblers: [service], percentage: () => 50, now: Date.now });
        fake.start(track());
        await vi.advanceTimersByTimeAsync(100_000);
        return { fake, detach };
    };

    it('are sent again with their original time when the next track starts', async () => {
        const scrobble = vi
            .fn<Scrobbler['scrobble']>(async () => undefined)
            .mockRejectedValueOnce(new TypeError('network'));
        const { fake } = await playOne(scrobble);
        const heard = scrobble.mock.calls[0]?.[1];
        fake.start(track({ id: '2' }));
        await vi.advanceTimersByTimeAsync(1000);
        expect(scrobble).toHaveBeenCalledTimes(2);
        expect(scrobble.mock.calls[1]?.[0].id).toBe('1');
        expect(scrobble.mock.calls[1]?.[1]).toBe(heard);
        fake.start(track({ id: '3' }));
        await vi.advanceTimersByTimeAsync(1000);
        expect(scrobble).toHaveBeenCalledTimes(2);
    });

    it('survive a restart of the app', async () => {
        const { detach } = await playOne(async () => Promise.reject(new ScrobbleApiError('busy', 16)));
        detach();
        const scrobble = vi.fn<Scrobbler['scrobble']>(async () => undefined);
        attachScrobbler(fakeSource().source, { scrobblers: [fakeScrobbler({ scrobble })], now: Date.now });
        await vi.advanceTimersByTimeAsync(0);
        expect(scrobble).toHaveBeenCalledTimes(1);
    });

    it('are dropped when the service refused them, went inactive or two weeks passed', async () => {
        const refused = vi.fn<Scrobbler['scrobble']>(async () =>
            Promise.reject(new ScrobbleApiError('bad session', 9))
        );
        const { fake } = await playOne(refused);
        fake.start(track({ id: '2' }));
        await vi.advanceTimersByTimeAsync(1000);
        expect(refused).toHaveBeenCalledTimes(1);

        const { detach } = await playOne(async () => Promise.reject(new TypeError('network')));
        detach();
        vi.setSystemTime(Date.now() + 14 * 24 * 3600 * 1000);
        const scrobble = vi.fn<Scrobbler['scrobble']>(async () => undefined);
        attachScrobbler(fakeSource().source, { scrobblers: [fakeScrobbler({ scrobble })], now: Date.now });
        await vi.advanceTimersByTimeAsync(0);
        expect(scrobble).not.toHaveBeenCalled();
        expect(localStorage.getItem('unsent-scrobbles')).toBeNull();
    });
});

describe('loveOnLike', () => {
    it('loves only on active services that opted in', () => {
        const yes = fakeScrobbler();
        const optedOut = fakeScrobbler({ lovesOnLike: () => false });
        const inactive = fakeScrobbler({ isActive: () => false });
        loveOnLike(track(), [yes, optedOut, inactive]);
        expect(yes.love).toHaveBeenCalledTimes(1);
        expect(optedOut.love).not.toHaveBeenCalled();
        expect(inactive.love).not.toHaveBeenCalled();
    });
});
