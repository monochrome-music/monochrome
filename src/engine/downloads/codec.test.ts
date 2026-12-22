import { describe, expect, it } from 'vitest';
import { losslessKind, remuxFlacFromMp4 } from './codec';

const chars = (value: string) => [...value].map((char) => char.charCodeAt(0));

const box = (type: string, body: number[]): number[] => {
    const size = body.length + 8;
    return [(size >>> 24) & 255, (size >>> 16) & 255, (size >>> 8) & 255, size & 255, ...chars(type), ...body];
};

const STREAMINFO = Array.from({ length: 34 }, (_, i) => i + 1);
const FRAMES = [0xff, 0xf8, 1, 2, 3, 4];

const mp4 = (entry: string, extra: number[], media: number[]) =>
    new Blob([
        new Uint8Array([
            ...box('ftyp', chars('isom0000')),
            ...box(
                'moov',
                box('stsd', [0, 0, 0, 0, 0, 0, 0, 1, ...box(entry, [...Array<number>(28).fill(0), ...extra])])
            ),
            ...box('mdat', media),
        ]),
    ]);

const DFLA = box('dfLa', [0, 0, 0, 0, 0x80, 0, 0, 34, ...STREAMINFO]);

describe('lossless detection', () => {
    it('tells FLAC, ALAC and AAC apart inside mp4', async () => {
        expect(await losslessKind(mp4('fLaC', DFLA, FRAMES))).toBe('flac-mp4');
        expect(await losslessKind(mp4('alac', [], [1, 2]))).toBe('alac');
        expect(await losslessKind(mp4('mp4a', [], [1, 2]))).toBeNull();
    });

    it('recognises native FLAC and rejects lossy ogg', async () => {
        expect(await losslessKind(new Blob([new Uint8Array([...chars('fLaC'), ...Array<number>(60).fill(0)])]))).toBe(
            'flac'
        );
        expect(await losslessKind(new Blob([new Uint8Array([...chars('OggS'), ...Array<number>(60).fill(0)])]))).toBe(
            null
        );
    });
});

describe('FLAC remux', () => {
    it('keeps the stream info and every frame byte', async () => {
        const flac = await remuxFlacFromMp4(mp4('fLaC', DFLA, FRAMES));
        expect([...new Uint8Array(await flac!.arrayBuffer())]).toEqual([
            ...chars('fLaC'),
            0x80,
            0,
            0,
            34,
            ...STREAMINFO,
            ...FRAMES,
        ]);
    });

    it('refuses media that does not start on a FLAC frame', async () => {
        expect(await remuxFlacFromMp4(mp4('fLaC', DFLA, [1, 2, 3]))).toBeNull();
        expect(await remuxFlacFromMp4(mp4('mp4a', [], FRAMES))).toBeNull();
    });
});
