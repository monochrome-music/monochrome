import { describe, expect, test } from 'vitest';
import { formatKeyLong, formatKeyShort, parseKey } from '../musicalKey.js';

describe('key notation', () => {
    test.each([
        ['Am', null, 'Am', 'A Minor (8A)'],
        ['A minor', null, 'Am', 'A Minor (8A)'],
        ['8A', null, 'Am', 'A Minor (8A)'],
        ['1m', null, 'Am', 'A Minor (8A)'],
        ['8B', null, 'C', 'C Major (8B)'],
        ['CM', null, 'C', 'C Major (8B)'],
        ['1d', null, 'C', 'C Major (8B)'],
        ['Gb', null, 'F♯', 'F♯ Major (2B)'],
        ['F#m', null, 'F♯m', 'F♯ Minor (11A)'],
        ['CSharp', 'MINOR', 'C♯m', 'C♯ Minor (12A)'],
        ['Eb', 'MAJOR', 'E♭', 'E♭ Major (5B)'],
        ['5A', null, 'Cm', 'C Minor (5A)'],
        ['1B', null, 'B', 'B Major (1B)'],
    ])('reads %s with scale %s', (text, scale, short, long) => {
        const key = parseKey(text, scale);
        expect(formatKeyShort(key)).toBe(short);
        expect(formatKeyLong(key)).toBe(long);
        expect(parseKey(short)).toEqual(key);
    });

    test.each(['', null, 'o', '13A', 'H', 'Unknown'])('rejects %s', (text) => {
        expect(parseKey(text)).toBeNull();
    });
});
