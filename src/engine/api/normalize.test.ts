import { describe, expect, test } from 'vitest';
import { normalizeTrack, scoreTrackCandidate } from './normalize';

describe('normalizeTrack', () => {
    test('maps a raw catalog track into the domain shape', () => {
        const track = normalizeTrack({
            id: '155142501534011392',
            title: 'Get Lucky (feat. Pharrell Williams and Nile Rodgers)',
            artistIds: ['153542153123926016', '152963535956086784'],
            artistNames: ['Daft Punk', 'Pharrell Williams'],
            releaseId: '155142458219433984',
            artwork: 'https://apiv2.monochrome.st/proxy/mi/155142458219433984-1A01.jpg',
            explicit: false,
            playable: true,
            duration: 369626,
            isrc: 'USQX91300108',
            recordingId: '156637005457920000',
        });
        expect(track.id).toBe('155142501534011392');
        expect(track.duration).toBe(370);
        expect(track.unavailable).toBe(false);
        expect(track.isrc).toBe('USQX91300108');
        expect(track.recordingId).toBe('156637005457920000');
        expect(track.artist).toMatchObject({ id: '153542153123926016', name: 'Daft Punk' });
        expect(track.artists).toHaveLength(2);
        expect(track.album?.id).toBe('155142458219433984');
        expect(track.audioQuality).toBe('LOSSLESS');
        expect(track.source).toEqual({ type: 'catalog' });
    });

    test('leaves the track number unknown when the catalog omits it', () => {
        expect(normalizeTrack({ title: 'Untitled' }).trackNumber).toBe(0);
        expect(normalizeTrack({ title: 'Untitled', trackNumber: 2, discNumber: 2 })).toMatchObject({
            trackNumber: 2,
            discNumber: 2,
        });
    });
});

describe('scoreTrackCandidate', () => {
    test('gives the highest score for an exact ISRC match', () => {
        const candidate = normalizeTrack({ isrc: 'USQX91300108', title: 'Different Title', artistNames: ['Other'] });
        expect(scoreTrackCandidate(candidate, { isrc: 'USQX91300108', title: 'Song X', artist: 'Artist Y' })).toBe(200);
    });

    test('scores high on matching title and artist', () => {
        const candidate = normalizeTrack({
            title: 'Get Lucky (feat. Pharrell Williams)',
            artistNames: ['Daft Punk'],
            duration: 248000,
        });
        expect(
            scoreTrackCandidate(candidate, { title: 'Get Lucky', artist: 'Daft Punk', duration: 247 })
        ).toBeGreaterThanOrEqual(150);
    });

    test('rejects a live recording for a studio track', () => {
        const target = { title: 'Forever Young', artist: 'Alphaville', duration: 227 };
        const live = normalizeTrack({ title: 'Forever Young (Live)', artistNames: ['Alphaville'], duration: 343933 });
        const untagged = normalizeTrack({ title: 'Forever Young', artistNames: ['Alphaville'], duration: 343933 });
        const studio = normalizeTrack({ title: 'Forever Young', artistNames: ['Alphaville'], duration: 226706 });
        expect(scoreTrackCandidate(live, target)).toBe(0);
        expect(scoreTrackCandidate(untagged, target)).toBe(0);
        expect(scoreTrackCandidate(studio, target)).toBeGreaterThanOrEqual(150);
        expect(scoreTrackCandidate({ ...live, duration: 227 }, target)).toBe(0);
        expect(
            scoreTrackCandidate(live, { ...target, title: 'Forever Young (Live)', duration: 344 })
        ).toBeGreaterThanOrEqual(150);
    });

    test('rejects clean edits for an uncensored target and prefers explicit versions', () => {
        const target = { title: 'Mask Off', artist: 'Future', duration: 204, explicit: true };
        const make = (title: string, explicit: boolean) =>
            normalizeTrack({ title, artistNames: ['Future'], duration: 204000, explicit });
        expect(scoreTrackCandidate(make('Mask Off (Clean)', false), target)).toBe(0);
        expect(scoreTrackCandidate(make('Mask Off - Edited', false), target)).toBe(0);
        expect(scoreTrackCandidate(make('Mask Off (Radio Edit)', true), target)).toBe(0);
        expect(scoreTrackCandidate(make('Mask Off', true), target)).toBeGreaterThan(
            scoreTrackCandidate(make('Mask Off', false), target)
        );
    });

    test('gives zero on completely mismatched tracks', () => {
        const candidate = normalizeTrack({ title: 'Karma Police', artistNames: ['Radiohead'], duration: 264000 });
        expect(scoreTrackCandidate(candidate, { title: 'Bohemian Rhapsody', artist: 'Queen', duration: 354 })).toBe(0);
    });
});
