import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { downloadTrackBlob } from '@/engine/downloads/track';
import type { PlayerCore } from '@/engine/playback/core';
import { Preloader } from '@/engine/playback/preload';
import type { StreamInfo } from '@/engine/playback/stream';
import type { Track } from '@/engine/types';
import { prepareListen } from './listen';
import { playUrl } from './listen-source';
import {
    activeSource,
    chosenSource,
    isCurrentSource,
    noteServed,
    onSourceFallback,
    servedBySource,
    setChosenSource,
} from './source-choice';

let serial = 0;
let track: Track;

const serve = (reply: (only: string | null, url: URL) => Response) => {
    const asked: URL[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = new URL(String(input), 'https://app.test');
        if (url.pathname === '/session') return Response.json({ session: 's', expires: 4_000_000_000 });
        if (url.pathname.startsWith('/a/')) return new Response(new Uint8Array(64));
        if (!url.pathname.startsWith('/api/v2/play/')) return new Response(null, { status: 404 });
        asked.push(url);
        return reply(url.searchParams.get('only'), url);
    });
    return asked;
};

const play = (name: string) =>
    Response.json({
        url: `https://node.test/a/${name}`,
        rid: name,
        exp: 0,
        quality: 'low',
        lossless: false,
        source: name,
    });
const missing = () => new Response(null, { status: 404 });

beforeEach(() => {
    serial += 1;
    track = {
        kind: 'track',
        id: `1618814570808893${10 + serial}`,
        title: 'Song',
        version: null,
        duration: 180,
        explicit: false,
        isrc: null,
        artist: { id: '1', name: 'Artist' },
        artists: [{ id: '1', name: 'Artist' }],
        album: null,
        trackNumber: 1,
        discNumber: 1,
        unavailable: false,
        audioQuality: 'LOSSLESS',
        recordingId: null,
        copyrights: [],
        source: { type: 'catalog' },
    } as unknown as Track;
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe('source choice', () => {
    test('is remembered per song and cleared by Automatic', () => {
        setChosenSource(track.id, 'fallback');
        expect(chosenSource(track.id)).toBe('fallback');
        expect(chosenSource('another')).toBeNull();
        expect(JSON.parse(localStorage.getItem('song-sources') ?? '{}')).toMatchObject({ [track.id]: 'fallback' });
        setChosenSource(track.id, null);
        expect(chosenSource(track.id)).toBeNull();
        expect(localStorage.getItem('song-sources')).not.toContain(track.id);
    });

    test('goes into the play request together with the failed id', () => {
        const url = new URL(playUrl('1', 'LOSSLESS', 'r1', 'fallback2'));
        expect(url.searchParams.get('only')).toBe('fallback2');
        expect(url.searchParams.get('failed')).toBe('r1');
        expect(new URL(playUrl('1', 'LOSSLESS')).searchParams.has('only')).toBe(false);
    });

    test('plays from the chosen source', async () => {
        const asked = serve((only) => play(only ?? 'auto'));
        setChosenSource(track.id, 'fallback');
        const listen = await prepareListen(track, 'LOW');
        expect(listen).toMatchObject({ only: 'fallback', url: 'https://node.test/a/fallback' });
        expect(asked).toHaveLength(1);
    });

    test('falls back to Automatic once, says so, and keeps the choice', async () => {
        const asked = serve((only) => (only ? missing() : play('auto')));
        const told = vi.fn();
        const stop = onSourceFallback(told);
        setChosenSource(track.id, 'fallback2');
        expect(await prepareListen(track, 'LOW')).toMatchObject({ only: null, url: 'https://node.test/a/auto' });
        expect(await prepareListen(track, 'LOW')).toMatchObject({ only: null });
        stop();
        expect(told).toHaveBeenCalledTimes(1);
        expect(told).toHaveBeenCalledWith(track, 'fallback2');
        expect(asked.map((url) => url.searchParams.get('only'))).toEqual(['fallback2', null, null]);
        expect(chosenSource(track.id)).toBe('fallback2');
        expect(activeSource(track.id)).toBeNull();
        setChosenSource(track.id, 'fallback2');
        expect(activeSource(track.id)).toBe('fallback2');
    });

    test('a rate limit is not treated as a missing source', async () => {
        serve(() => new Response(null, { status: 429 }));
        setChosenSource(track.id, 'newapi');
        vi.useFakeTimers();
        const rejected = expect(prepareListen(track, 'LOW', { attempt: 9 })).rejects.toThrow();
        await vi.runAllTimersAsync();
        await rejected;
        expect(activeSource(track.id)).toBe('newapi');
    });

    test('streams from another source stop being current when the choice changes', () => {
        expect(isCurrentSource(track.id, 'auto')).toBe(true);
        setChosenSource(track.id, 'newapi');
        expect(isCurrentSource(track.id, 'auto')).toBe(false);
        expect(isCurrentSource(track.id, 'fallback')).toBe(false);
        expect(isCurrentSource(track.id, 'newapi')).toBe(true);
        expect(isCurrentSource(track.id, null)).toBe(true);
    });

    test('a preloaded stream from another source is dropped', () => {
        vi.useFakeTimers();
        const preloader = new Preloader({ active: null } as unknown as PlayerCore);
        preloader.store(track.id, { url: 'auto', source: 'auto', preloader: null } as unknown as StreamInfo);
        expect(preloader.get(track.id)).not.toBeNull();
        setChosenSource(track.id, 'fallback');
        expect(preloader.get(track.id)).toBeNull();
        setChosenSource(track.id, null);
        expect(preloader.get(track.id)).toBeNull();
    });

    test('remembers what each source delivered', () => {
        noteServed(track.id, 'fallback', 'FLAC 16/44.1');
        expect(servedBySource(track.id, 'fallback')).toBe('FLAC 16/44.1');
        expect(servedBySource(track.id, 'newapi')).toBeNull();
    });

    test('downloads use the chosen source and fall back when it is missing', async () => {
        const asked = serve((only) => (only === 'fallback2' ? missing() : play(only ?? 'auto')));
        setChosenSource(track.id, 'fallback');
        const chosen = await downloadTrackBlob(track, 'LOW', {});
        expect(chosen.source).toBe('fallback');
        setChosenSource(track.id, 'fallback2');
        const fallen = await downloadTrackBlob(track, 'LOW', {});
        expect(fallen.source).toBeNull();
        expect(asked.at(-1)?.searchParams.has('only')).toBe(false);
        expect(activeSource(track.id)).toBeNull();
    });
});
