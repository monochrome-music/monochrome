import { describe, expect, it } from 'vitest';
import { activeLine, lyricLines } from './lines';

const base = { synced: null, plain: null, provider: 'x' };
const ttml = '<tt><body><div><p begin="1.0" end="2.0">One</p><p begin="3.0" end="4.0">Two</p></div></body></tt>';

describe('miniplayer lyric lines', () => {
    it('reads synced text first and falls back to TTML', () => {
        expect(lyricLines({ ...base, synced: '[00:02.00]Hey', ttml }).map((line) => line.text)).toEqual(['Hey']);
        expect(lyricLines({ ...base, ttml }).map((line) => line.text)).toEqual(['One', 'Two']);
        expect(lyricLines({ ...base, plain: 'Only text' })).toEqual([]);
        expect(lyricLines(null)).toEqual([]);
    });

    it('picks the line being sung', () => {
        const lines = lyricLines({ ...base, ttml });
        expect([0, 1000, 2500, 3000, 9000].map((ms) => activeLine(lines, ms))).toEqual([-1, 0, 0, 1, 1]);
    });
});
