import { describe, expect, test } from 'vitest';
import type { SmartRule, SmartRules, Track } from '../types';
import { evaluate, isSupported, type Candidate } from './rules';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

const item = (id: string, patch: Partial<Omit<Candidate, 'track'>> = {}, track: Partial<Track> = {}): Candidate => ({
    track: {
        kind: 'track',
        id,
        title: `Track ${id}`,
        version: null,
        duration: 1,
        explicit: false,
        isrc: null,
        artist: { id: 'a', name: 'Artist' },
        artists: [{ id: 'a', name: 'Artist' }],
        album: { id: 'al', title: 'Album', cover: null, releaseDate: '2013-07-29', label: null, copyright: null },
        trackNumber: 1,
        discNumber: 1,
        unavailable: false,
        audioQuality: 'LOSSLESS',
        recordingId: null,
        copyrights: [],
        source: { type: 'catalog' },
        ...track,
    },
    likedAt: 0,
    playedAt: 0,
    skippedAt: 0,
    plays: 0,
    skips: 0,
    ...patch,
});

const run = (rules: SmartRule[], items: Candidate[], extra: Partial<SmartRules> = {}) =>
    evaluate({ match: 'all', rules, sort: 'title', limit: null, ...extra }, items, NOW).map((track) => track.id);

describe('smart playlist rules', () => {
    test('liked and play count combine with all or any', () => {
        const items = [item('1', { likedAt: 5 }), item('2', { plays: 9 }), item('3', { likedAt: 5, plays: 9 })];
        const rules: SmartRule[] = [
            { field: 'liked', op: 'is', value: 'true' },
            { field: 'playCount', op: 'atLeast', value: '5' },
        ];
        expect(run(rules, items)).toEqual(['3']);
        expect(run(rules, items, { match: 'any' })).toEqual(['1', '2', '3']);
        expect(run([{ field: 'liked', op: 'is', value: 'false' }], items)).toEqual(['2']);
    });

    test('never played songs count as not played recently', () => {
        const items = [item('1'), item('2', { playedAt: NOW - DAY }), item('3', { playedAt: NOW - 40 * DAY })];
        expect(run([{ field: 'lastPlayed', op: 'inLast', value: '30' }], items)).toEqual(['2']);
        expect(run([{ field: 'lastPlayed', op: 'notInLast', value: '30' }], items)).toEqual(['1', '3']);
    });

    test('text ignores case and checks every artist', () => {
        const items = [
            item(
                '1',
                {},
                {
                    artists: [
                        { id: 'x', name: 'A' },
                        { id: 'y', name: 'Sampha' },
                    ],
                }
            ),
            item('2'),
        ];
        expect(run([{ field: 'artist', op: 'is', value: 'sampha' }], items)).toEqual(['1']);
        expect(run([{ field: 'artist', op: 'notContains', value: 'SAMP' }], items)).toEqual(['2']);
    });

    test('unknown years never match', () => {
        const items = [item('1'), item('2', {}, { album: null })];
        expect(run([{ field: 'year', op: 'atMost', value: '2020' }], items)).toEqual(['1']);
    });

    test('sorts before limiting, and random is stable within a day', () => {
        const items = ['1', '2', '3', '4'].map((id) => item(id, { plays: Number(id) }));
        expect(run([], items, { sort: 'mostPlayed', limit: 2 })).toEqual(['4', '3']);
        expect(run([], items, { sort: 'random' })).toEqual(run([], [...items].reverse(), { sort: 'random' }));
    });

    test('rules from a newer version are not evaluated', () => {
        const smart = { match: 'all', rules: [{ field: 'mood', op: 'is', value: 'x' }], sort: 'title', limit: null };
        expect(isSupported(smart as unknown as SmartRules)).toBe(false);
    });
});
