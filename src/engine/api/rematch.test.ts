import { describe, expect, it } from 'vitest';
import type { Track } from '../types';
import { isSameSong } from './rematch';

const song = (title: string, overrides: Partial<Track> = {}) =>
    ({
        id: title,
        title,
        version: null,
        duration: 200,
        explicit: false,
        isrc: null,
        artist: { id: '', name: 'Artist' },
        artists: [],
        ...overrides,
    }) as unknown as Track;

describe('isSameSong', () => {
    it.each([
        [song('Song'), song('SONG!')],
        [song('Song'), song('Song - Remastered 2011')],
        [song('Song (2011 Remaster)'), song('Song')],
        [song('Song'), song('Song (feat. Someone)')],
        [song('Song'), song('Song', { duration: 203 })],
        [song('夜に駆ける'), song('夜に駆ける')],
        [song('Song', { version: 'Live' }), song('Song (Live)')],
        [song('Song', { isrc: 'US-AAA-11-00001' }), song('Other name', { isrc: 'usaaa1100001' })],
    ])('matches %#', (a, b) => expect(isSameSong(a, b)).toBe(true));

    it.each([
        [song('Song'), song('Song (Live)')],
        [song('Song'), song('Song (Remix)')],
        [song('Song'), song('Song feat. Someone - Live')],
        [song('Song'), song('Song', { version: 'Acoustic' })],
        [song('Song'), song('Song', { duration: 204 })],
        [song('Song'), song('Song', { duration: 0 })],
        [song('Song'), song('Song', { explicit: true })],
        [song('Song'), song('Song', { artist: { id: '', name: 'Cover Band' } as never })],
        [song('夜に駆ける'), song('怪物')],
        [song('!!!'), song('???')],
    ])('rejects %#', (a, b) => expect(isSameSong(a, b)).toBe(false));
});
