import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Track } from '@/engine/types';
import { bulkRunner, type BulkPlan } from './bulk';
import type { DownloadWriter } from './writers';

const asked: string[] = [];
const broken = new Set<string>();

vi.mock('@/engine/api/catalog', () => ({ getAlbum: async () => null, getTrack: async () => null }));

vi.mock('./track', () => ({
    downloadTrackBlob: async (track: Track) => {
        asked.push(track.id);
        if (broken.has(track.id)) throw new Error(`no ${track.id}`);
        return { blob: new Blob([track.id]), extension: 'flac', track, lyrics: null, lossy: track.id === 'a' };
    },
}));

const track = (id: string) =>
    ({ id, title: id, artist: { id: 'x', name: 'X' }, artists: [{ id: 'x', name: 'X' }] }) as unknown as Track;

const plan = (...sections: string[][]): BulkPlan => ({
    kind: 'playlist',
    name: 'Mix',
    folder: 'Mix',
    trackCount: sections.flat().length,
    sectionCount: sections.length,
    async *sections() {
        for (const [index, ids] of sections.entries())
            yield {
                kind: 'playlist',
                folder: `Mix ${index}`,
                baseName: 'Mix',
                tracks: ids.map(track),
                info: { title: 'Mix' },
                cover: null,
            };
    },
});

const recorder = () => {
    const files: string[] = [];
    const text = new Map<string, string>();
    const writer: DownloadWriter = {
        async write(entries) {
            for await (const entry of entries) {
                files.push(entry.name);
                if (typeof entry.input === 'string') text.set(entry.name, entry.input);
            }
        },
    };
    return { files, text, writer };
};

const songs = (files: readonly string[]) => files.filter((name) => name.endsWith('.flac'));
const run = () => ({ signal: new AbortController().signal });

beforeEach(() => {
    asked.length = 0;
    broken.clear();
});

describe('retrying a bulk download', () => {
    test('asks only for the songs that failed and keeps their numbers', async () => {
        const { files, text, writer } = recorder();
        const start = bulkRunner(plan(['a', 'b', 'c', 'd']), 'LOSSLESS' as never, writer);
        broken.add('b').add('d');
        expect(await start(run())).toMatchObject({ total: 4, failed: 2 });
        const first = songs(files);
        expect(first).toHaveLength(2);
        asked.length = files.length = 0;
        broken.delete('b');
        const second = await start(run());
        expect(new Set(asked)).toEqual(new Set(['b', 'd']));
        expect(second).toMatchObject({ total: 4, failed: 1, lossyTitles: ['X - a'] });
        expect(songs(files)).toHaveLength(1);
        expect(songs(files)[0]).toMatch(/2/);
        asked.length = files.length = 0;
        broken.clear();
        expect(await start(run())).toMatchObject({ total: 4, failed: 0, failedTitles: [] });
        expect(asked).toEqual(['d']);
        const list = [...text.entries()].find(([name]) => name.endsWith('.m3u') || name.endsWith('.m3u8'));
        for (const name of first) expect(list?.[1]).toContain(name.split('/').pop());
    });

    test('skips releases that finished', async () => {
        const { files, writer } = recorder();
        const start = bulkRunner(plan(['a', 'b'], ['c', 'd']), 'LOSSLESS' as never, writer);
        broken.add('c');
        await start(run());
        asked.length = files.length = 0;
        broken.clear();
        const counts: number[] = [];
        await start({ ...run(), onProgress: ({ sectionCount }) => counts.push(sectionCount) });
        expect(asked).toEqual(['c']);
        expect(files.every((name) => name.startsWith('Mix 1/'))).toBe(true);
        expect(new Set(counts)).toEqual(new Set([1]));
    });

    test('puts the missing songs in their own archive', async () => {
        const main = recorder();
        const rest = recorder();
        const start = bulkRunner(plan(['a', 'b']), 'LOSSLESS' as never, { ...main.writer, remainder: rest.writer });
        broken.add('b');
        await start(run());
        const saved = main.files.length;
        broken.clear();
        await start(run());
        expect(main.files).toHaveLength(saved);
        expect(songs(rest.files)).toHaveLength(1);
    });

    test('a cancelled retry still knows what is missing, and a total failure starts over', async () => {
        const { writer } = recorder();
        const start = bulkRunner(plan(['a', 'b']), 'LOSSLESS' as never, writer);
        broken.add('a').add('b');
        await start(run());
        asked.length = 0;
        broken.delete('a');
        await start(run());
        expect(new Set(asked)).toEqual(new Set(['a', 'b']));
        await expect(start({ signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
        asked.length = 0;
        broken.clear();
        await start(run());
        expect(asked).toEqual(['b']);
    });
});
