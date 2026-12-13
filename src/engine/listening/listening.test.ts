import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlaybackEventSource } from '@/engine/scrobble/types';
import type { Track } from '@/engine/types';
import {
    dislikedArtistIds,
    emptyListeningData,
    frequentlySkippedIds,
    recordArtistAffinity,
    recordTrackSignal,
    shortPlayIds,
    topArtists,
    trackScore,
    trimListeningData,
    type ListeningData,
} from './data';

const KEY = 'monochrome-listening-data';

const track = (id: string, artistId = 'a', duration = 200): Track => ({
    kind: 'track',
    id,
    title: id,
    version: null,
    duration,
    explicit: false,
    isrc: null,
    artist: { id: artistId, name: `Artist ${artistId}` },
    artists: [{ id: artistId, name: `Artist ${artistId}` }],
    album: null,
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
});

const play = (data: ListeningData, t: Track, playTime: number, skipped = false, now = 1) => {
    recordTrackSignal(data, { track: t, playTime, duration: t.duration }, skipped, now);
    recordArtistAffinity(data, { track: t, playTime, duration: t.duration }, skipped);
};

const stored = (): ListeningData => JSON.parse(localStorage.getItem(KEY) ?? 'null') as ListeningData;

describe('listening signals', () => {
    it('counts skips, completions and a smoothed completion ratio', () => {
        const data = emptyListeningData();
        const t = track('1');
        play(data, t, 200);
        play(data, t, 3);
        play(data, t, 100, true);
        expect(data.tracks['1']).toMatchObject({ playCount: 3, skipCount: 2, completionCount: 1, totalPlayTime: 303 });
        expect(data.tracks['1']?.avgCompletionRatio).toBeCloseTo(0.8 * (0.8 * 1 + 0.2 * 0.015) + 0.2 * 0.5);
    });

    it('updates artist affinity once per artist credit', () => {
        const data = emptyListeningData();
        play(data, track('1'), 200);
        expect(data.artists['a']).toMatchObject({ name: 'Artist a', affinity: 1.9, playCount: 2, skipCount: 0 });
        play(data, track('1'), 10, true);
        expect(data.artists['a']?.affinity).toBeCloseTo(1.9 * 0.81 - 0.5 * 0.9 - 0.5);
    });

    it('scores tracks from completion, skips and play count', () => {
        const data = emptyListeningData();
        play(data, track('1'), 200);
        expect(trackScore(data.tracks['1'])).toBeCloseTo(2 + 3 + 0.5);
        expect(trackScore(undefined)).toBe(0);
    });

    it('derives top and disliked artists and bad tracks', () => {
        const data = emptyListeningData();
        play(data, track('good', 'g'), 200);
        play(data, track('bad', 'b'), 2, true);
        play(data, track('bad', 'b'), 2, true);
        expect(topArtists(data, 5).map((a) => a.id)).toEqual(['g', 'b']);
        expect([...dislikedArtistIds(data)]).toEqual(['b']);
        expect([...frequentlySkippedIds(data, 10)]).toEqual(['bad']);
        expect([...shortPlayIds(data, 10)]).toEqual(['bad']);
    });

    it('keeps the most recent tracks and highest affinity artists', () => {
        const data = emptyListeningData();
        for (let i = 0; i < 2001; i++) play(data, track(String(i), String(i)), 200, false, i);
        const trimmed = trimListeningData(data);
        expect(Object.keys(trimmed.tracks)).toHaveLength(2000);
        expect(trimmed.tracks['0']).toBeUndefined();
        expect(Object.keys(trimmed.artists)).toHaveLength(500);
    });
});

describe('listening tracker', () => {
    let listeners: { start: (t: Track) => void; progress: (c: number, d: number) => void; end: () => void };
    let clock = 0;
    let detach: () => void = () => undefined;

    afterEach(() => detach());

    beforeEach(async () => {
        localStorage.clear();
        vi.resetModules();
        const { attachListeningTracker } = await import('./tracker');
        const source = {
            onTrackStart: (l: (t: Track) => void) => ((listeners.start = l), () => undefined),
            onProgress: (l: (c: number, d: number) => void) => ((listeners.progress = l), () => undefined),
            onEnd: (l: () => void) => ((listeners.end = l), () => undefined),
        } as unknown as PlaybackEventSource;
        listeners = { start: () => undefined, progress: () => undefined, end: () => undefined };
        clock = 0;
        detach = attachListeningTracker(source, () => clock);
    });

    const advance = (from: number, to: number, duration = 200) => {
        for (let t = from; t <= to; t++) listeners.progress(t, duration);
    };

    it('records a completed play with artist affinity', () => {
        listeners.start(track('1'));
        advance(1, 200);
        listeners.end();
        expect(stored().tracks['1']).toMatchObject({ playCount: 1, completionCount: 1, totalPlayTime: 199 });
        expect(stored().artists['a']?.affinity).toBeCloseTo(1.9);
    });

    it('treats a track change as a skip and ignores seek jumps', () => {
        listeners.start(track('1'));
        advance(1, 10);
        listeners.progress(150, 200);
        advance(151, 160);
        listeners.start(track('2'));
        expect(stored().tracks['1']).toMatchObject({ playCount: 1, skipCount: 1, totalPlayTime: 19 });
        expect(stored().artists['a']).toMatchObject({ skipCount: 2 });
        expect(stored().tracks['2']).toBeUndefined();
    });

    it('falls back to wall time for artist affinity when no progress was seen', () => {
        listeners.start(track('1'));
        clock = 190_000;
        listeners.end();
        expect(stored().tracks['1']).toMatchObject({ skipCount: 1, totalPlayTime: 0 });
        expect(stored().artists['a']?.totalPlayTime).toBe(380);
    });

    it('records the current play without artist affinity on page hide', () => {
        listeners.start(track('1'));
        advance(1, 30);
        window.dispatchEvent(new Event('pagehide'));
        expect(stored().tracks['1']).toMatchObject({ playCount: 1, skipCount: 0 });
        expect(stored().artists).toEqual({});
    });
});

describe('smart recommendations', () => {
    const seed = (data: ListeningData) => localStorage.setItem(KEY, JSON.stringify(data));

    beforeEach(() => {
        localStorage.clear();
        vi.resetModules();
    });

    it('drops tracks by disliked artists and frequently skipped tracks, ranking top artists first', async () => {
        const data = emptyListeningData();
        play(data, track('liked', 'g'), 200);
        play(data, track('skipped', 's'), 150);
        play(data, track('skipped', 's'), 2, true);
        play(data, track('skipped', 's'), 2, true);
        play(data, track('x', 'b'), 2, true);
        play(data, track('x', 'b'), 2, true);
        seed(data);
        const { refineRecommendations } = await import('./smart');
        const recs = [track('n1', 'z'), track('skipped', 's'), track('n2', 'b'), track('n3', 'g')];
        expect(refineRecommendations(recs).map((t) => t.id)).toEqual(['n3', 'n1']);
    });

    it('prefers liked library tracks as seeds and excludes abandoned ones', async () => {
        const data = emptyListeningData();
        for (let i = 0; i < 3; i++) play(data, track('abandoned', 'd'), 10);
        seed(data);
        const { smartSeeds } = await import('./smart');
        const seeds = smartSeeds({
            favoriteTracks: [track('f', 'c')],
            playlistTracks: [track('p', 'c'), track('abandoned', 'd')],
            history: [track('h', 'c')],
        });
        expect(seeds.map((t) => t.id).sort()).toEqual(['f', 'h', 'p']);
    });

    it('builds adaptive queue seeds from unplayed queue tracks then library seeds', async () => {
        const { adaptiveQueueSeeds } = await import('./smart');
        const seeds = adaptiveQueueSeeds([track('q1'), track('q2'), track('q3'), track('q4')], ['q1'], {
            favoriteTracks: [track('f1'), track('q2')],
            playlistTracks: [],
            history: [],
        });
        expect(seeds.map((t) => t.id)).toEqual(['q2', 'q3', 'q4', 'f1']);
    });
});
