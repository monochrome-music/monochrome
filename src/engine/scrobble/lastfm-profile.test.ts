import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLastfmRecentTracks, getLastfmTopAlbums, lastfmImage, toLastfmEntry } from './lastfm-profile';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('lastfmImage', () => {
    it('prefers the largest real image', () => {
        expect(
            lastfmImage([
                { size: 'small', '#text': 'https://img/s.jpg' },
                { size: 'extralarge', '#text': 'https://img/xl.jpg' },
            ])
        ).toBe('https://img/xl.jpg');
    });

    it('skips the Last.fm star placeholder', () => {
        expect(
            lastfmImage([
                { size: 'extralarge', '#text': 'https://img/2a96cbd8b46e442fc41c2b86b821562f.png' },
                { size: 'medium', '#text': 'https://img/m.jpg' },
            ])
        ).toBe('https://img/m.jpg');
        expect(lastfmImage([{ size: 'large', '#text': '' }])).toBeNull();
        expect(lastfmImage(undefined)).toBeNull();
    });
});

describe('toLastfmEntry', () => {
    it('reads artist names in every shape Last.fm sends', () => {
        expect(toLastfmEntry({ name: 'a', artist: { '#text': 'X' } }).artist).toBe('X');
        expect(toLastfmEntry({ name: 'a', artist: { name: 'Y' } }).artist).toBe('Y');
        expect(toLastfmEntry({ name: 'a', artist: 'Z' }).artist).toBe('Z');
        expect(toLastfmEntry({ name: 'a' }).artist).toBe('Unknown Artist');
    });

    it('parses now playing, timestamps and play counts', () => {
        const entry = toLastfmEntry({ name: 'a', playcount: '1234', date: { uts: '10' } });
        expect(entry).toMatchObject({ playcount: 1234, playedAt: 10_000, nowPlaying: false });
        expect(toLastfmEntry({ name: 'a', '@attr': { nowplaying: 'true' } }).nowPlaying).toBe(true);
    });
});

describe('Last.fm profile requests', () => {
    it('requests recent tracks for the user and wraps a single item', async () => {
        const fetch = vi.fn(
            async () => new Response(JSON.stringify({ recenttracks: { track: { name: 'Song', artist: 'A' } } }))
        );
        vi.stubGlobal('fetch', fetch);
        const tracks = await getLastfmRecentTracks('some user');
        expect(tracks.map((t) => t.name)).toEqual(['Song']);
        const url = new URL(String((fetch.mock.calls[0] as unknown[])[0]));
        expect(url.searchParams.get('method')).toBe('user.getrecenttracks');
        expect(url.searchParams.get('user')).toBe('some user');
        expect(url.searchParams.get('limit')).toBe('5');
    });

    it('returns an empty list when the section is missing', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(JSON.stringify({ error: 6 })))
        );
        expect(await getLastfmTopAlbums('nobody')).toEqual([]);
    });
});
