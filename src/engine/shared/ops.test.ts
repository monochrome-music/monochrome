import { describe, expect, it, vi } from 'vitest';
import type { Track } from '../types';
import { diffTracks, type SharedOp } from './ops';

vi.mock('../storage/wire', () => ({ encodeTrack: (track: Track) => ({ id: track.id }) }));

const list = (ids: string) => [...ids].map((id) => ({ id }) as unknown as Track);

const apply = (ids: string, ops: SharedOp[]) => {
    const rows = [...ids];
    for (const op of ops) {
        if (op.op === 'remove') op.ids.forEach((id) => rows.splice(rows.indexOf(id), 1));
        if (op.op === 'add') rows.push(...op.tracks.map((track) => String(track.id)));
        if (op.op === 'move') {
            rows.splice(rows.indexOf(op.id), 1);
            rows.splice(op.before === null ? rows.length : rows.indexOf(op.before), 0, op.id);
        }
    }
    return rows.join('');
};

describe('diffTracks', () => {
    it.each([
        ['abc', 'abc', 0],
        ['abcdef', 'bcdefa', 1],
        ['abcdef', 'fabcde', 1],
        ['abcdef', 'fedcba', 5],
        ['abcd', 'xaybzdc', 6],
        ['abc', '', 1],
        ['', 'abc', 1],
        ['abcde', 'edx', 3],
    ])('turns "%s" into "%s"', (from, to, most) => {
        const ops = diffTracks(list(from), list(to));
        expect(apply(from, ops)).toBe(to);
        expect(ops.length).toBeLessThanOrEqual(most);
    });

    it('drops repeated songs', () => {
        expect(apply('ab', diffTracks(list('ab'), list('abab')))).toBe('ab');
    });
});
