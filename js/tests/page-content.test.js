import { beforeEach, describe, expect, test } from 'vitest';
import robots from '../../public/robots.txt?raw';
import sitemap from '../../public/sitemap.xml?raw';
import llms from '../../public/llms.txt?raw';
import { albumsOfTracks } from '../deezer-recs.js';
import { listeningTracker } from '../listening-tracker.js';
import { setPageMeta } from '../pageMeta.js';
import { getFaqSchema, PAGES, SITE_ORIGIN } from '../siteMeta.js';
import { formatListeningTime } from '../ui/pages/statsPage.js';
import { getTrackSubtitleHTML } from '../trackMarkup.js';

const subtitle = (track, context) => {
    const element = document.createElement('div');
    element.innerHTML = getTrackSubtitleHTML(track, context);
    return element.textContent.replace(/\s+/g, ' ').trim();
};

describe('Track subtitles', () => {
    const page = { id: 1, name: 'Main Artist' };
    const guest = { id: 2, name: 'Guest' };

    test('name the artist in mixed lists', () => {
        expect(subtitle({ id: 9, artist: page, artists: [page] })).toBe('Main Artist');
    });

    test('drop the artist on their own page but keep guests', () => {
        expect(subtitle({ id: 9, artist: page, artists: [page] }, { artist: page })).toBe('');
        expect(subtitle({ id: 9, artist: page, artists: [page, guest] }, { artist: page })).toBe('With Guest');
    });
});

describe('Search and AI metadata', () => {
    test('the sitemap lists exactly the pages open to search engines', () => {
        const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url));
        const indexed = Object.keys(PAGES).filter((path) => PAGES[path].index !== false);
        expect(listed.map(({ pathname }) => pathname).sort()).toEqual(indexed.sort());
        expect(listed.every(({ origin }) => origin === SITE_ORIGIN)).toBe(true);
        expect(robots).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
        expect(llms).toContain(SITE_ORIGIN);
    });

    test('titles and descriptions fit in a search result', () => {
        for (const { title, description } of Object.values(PAGES)) {
            expect(title.length).toBeLessThanOrEqual(60);
            expect(description.length).toBeLessThanOrEqual(200);
        }
    });

    test('every FAQ entry in the structured data has an answer', () => {
        const { mainEntity } = getFaqSchema();
        expect(mainEntity.length).toBeGreaterThan(0);
        expect(mainEntity.every(({ name, acceptedAnswer }) => name && acceptedAnswer.text)).toBe(true);
    });

    test('a page sets its title and description', () => {
        setPageMeta({ title: 'Discovery', description: 'An album.' });
        expect(document.title).toContain('Discovery');
    });
});

describe('Listening stats', () => {
    beforeEach(() => listeningTracker.clear());

    test('counts the main artist once although it is also in the artist list', () => {
        const artist = { id: 1, name: 'Artist' };
        const track = { id: 's1', artist, artists: [artist] };
        listeningTracker._recordTrackSignal('s1', 100, 200, false);
        listeningTracker.updateArtistAffinity(track, 100, 200, false);
        const summary = listeningTracker.getSummary();
        expect(summary).toMatchObject({ playCount: 1, trackCount: 1, artistCount: 1, totalPlayTime: 100 });
        expect(summary.topArtists[0]).toMatchObject({ name: 'Artist', playCount: 1 });
    });

    test('formats time in hours and minutes', () => {
        expect([45, 120, 3600, 5400].map(formatListeningTime)).toEqual(['Under 1 Min', '2 Min', '1 H', '1 H 30 Min']);
    });
});

test('trending albums are taken from trending tracks without repeats', () => {
    const artist = { name: 'Artist' };
    const tracks = [1, 2, 1].map((id) => ({ album: { id }, artist }));
    expect(albumsOfTracks(tracks).map(({ id }) => id)).toEqual([1, 2]);
});
