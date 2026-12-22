import { describe, expect, test } from 'vitest';
import { bytesReader } from './bytes';
import { parseId3 } from './id3';
import { mpegDuration } from './mpeg';
import { losslessProbe } from './scan';
import { readTags } from './tags';

const encoder = new TextEncoder();
const concat = (...parts: (Uint8Array | number[])[]) => Uint8Array.from(parts.flatMap((part) => [...part]));
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const le32 = (n: number) => be32(n).reverse();
const be24 = (n: number) => [(n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const safe = (n: number) => [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];

const flacBlock = (type: number, body: Uint8Array, last = false) =>
    concat([(last ? 0x80 : 0) | type], be24(body.length), body);

const streamInfo = (sampleRate: number, samples: number) => {
    const body = new Uint8Array(34);
    body[10] = (sampleRate >> 12) & 0xff;
    body[11] = (sampleRate >> 4) & 0xff;
    body[12] = ((sampleRate & 0x0f) << 4) | 0x02;
    body.set(be32(samples), 14);
    return body;
};

const comments = (entries: string[]) =>
    concat(
        le32(3),
        encoder.encode('enc'),
        le32(entries.length),
        ...entries.map((entry) => concat(le32(encoder.encode(entry).length), encoder.encode(entry)))
    );

const picture = (type: number, data: number[]) =>
    concat(
        be32(type),
        be32(9),
        encoder.encode('image/png'),
        be32(0),
        be32(0),
        be32(0),
        be32(0),
        be32(0),
        be32(data.length),
        data
    );

const id3Frame = (id: string, body: Uint8Array, version: number) =>
    concat(encoder.encode(id), version === 4 ? safe(body.length) : be32(body.length), [0, 0], body);

const id3 = (version: number, frames: Uint8Array[]) => {
    const body = concat(...frames);
    return concat(encoder.encode('ID3'), [version, 0, 0], safe(body.length), body);
};

const text = (value: string) => concat([3], encoder.encode(value));

describe('flac tags', () => {
    test('reads vorbis comments, duration and front cover', async () => {
        const file = concat(
            encoder.encode('fLaC'),
            flacBlock(0, streamInfo(44100, 44100 * 90)),
            flacBlock(4, comments(['TITLE=Song', 'ARTIST=A; B', 'ALBUM=Record', 'TRACKNUMBER=3/12', 'DATE=2001'])),
            flacBlock(6, picture(0, [1])),
            flacBlock(6, picture(3, [9, 9]), true)
        );
        const tags = await readTags(bytesReader(file), file.length, false);
        expect(tags).toMatchObject({
            title: 'Song',
            artists: ['A', 'B'],
            album: 'Record',
            trackNumber: 3,
            date: '2001',
            duration: 90,
        });
        expect(tags.cover?.mime).toBe('image/png');
        expect([...(tags.cover?.data ?? [])]).toEqual([9, 9]);
    });
});

describe('lossless probe', () => {
    test('reads bit depth and sample rate from flac files', async () => {
        const info = streamInfo(96000, 96000);
        info[12] = ((info[12] ?? 0) & 0xf0) | 0x03;
        info[13] = 0x70;
        const probe = await losslessProbe(new Blob([concat(encoder.encode('fLaC'), flacBlock(0, info, true))]));
        expect(probe).toMatchObject({ codec: 'flac', bitDepth: 24, sampleRateHz: 96000, channels: 2 });
    });

    test('ignores lossy files', async () => {
        expect(await losslessProbe(new Blob([id3(4, [])]))).toBeUndefined();
    });
});

describe('id3 tags', () => {
    test('reads v2.4 text frames, multiple values and picture', () => {
        const apic = concat([0], encoder.encode('image/jpeg'), [0, 3], encoder.encode('d'), [0], [7, 8]);
        const tag = id3(4, [
            id3Frame('TIT2', text('Title'), 4),
            id3Frame('TPE1', text('One\0Two'), 4),
            id3Frame('TALB', text('Album'), 4),
            id3Frame('TPE2', text('Various'), 4),
            id3Frame('TRCK', text('5'), 4),
            id3Frame('TLEN', text('183000'), 4),
            id3Frame('APIC', apic, 4),
        ]);
        const tags = parseId3(tag);
        expect(tags).toMatchObject({
            title: 'Title',
            artists: ['One', 'Two'],
            album: 'Album',
            albumArtist: 'Various',
            trackNumber: 5,
            duration: 183,
        });
        expect(tags.cover).toEqual({ mime: 'image/jpeg', data: Uint8Array.from([7, 8]) });
    });

    test('decodes v2.3 utf-16 text', () => {
        const utf16 = concat(
            [1, 0xff, 0xfe],
            [...'Hé'].flatMap((char) => [char.charCodeAt(0), 0])
        );
        expect(parseId3(id3(3, [id3Frame('TIT2', utf16, 3)])).title).toBe('Hé');
    });

    test('ignores data without a tag', () => {
        expect(parseId3(new Uint8Array(20)).title).toBeNull();
    });
});

describe('mpeg duration', () => {
    const header = [0xff, 0xfb, 0x90, 0x00];

    test('uses the xing frame count', () => {
        const frame = new Uint8Array(200);
        frame.set(header);
        frame.set(encoder.encode('Xing'), 36);
        frame.set(be32(1), 40);
        frame.set(be32(1000), 44);
        expect(mpegDuration(frame, 0, 10_000)).toBeCloseTo((1000 * 1152) / 44100);
    });

    test('estimates constant bitrate from file size', () => {
        const frame = concat([0, 0], header, new Uint8Array(100));
        expect(mpegDuration(frame, 0, 128_000 / 8 + 2)).toBeCloseTo(1);
    });

    test('reads id3 then mpeg for mp3 files', async () => {
        const tag = id3(3, [id3Frame('TIT2', text('X'), 3)]);
        const file = concat(tag, header, new Uint8Array(100));
        const tags = await readTags(bytesReader(file), tag.length + 128_000 / 8, true);
        expect(tags.title).toBe('X');
        expect(tags.duration).toBeCloseTo(1);
    });
});
