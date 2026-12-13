import { ascii, decodeText, syncsafe, uint24be, uint32be } from './bytes';
import { emptyTags, leadingNumber, splitArtists, type LocalCover, type LocalTags } from './types';

const FRAMES: Record<string, string> = {
    TT2: 'TIT2',
    TP1: 'TPE1',
    TP2: 'TPE2',
    TAL: 'TALB',
    TRK: 'TRCK',
    TPA: 'TPOS',
    TYE: 'TYER',
    TRC: 'TSRC',
    TLE: 'TLEN',
    PIC: 'APIC',
};

const FRONT_COVER = 3;

export const id3Size = (header: Uint8Array): number => {
    if (ascii(header, 0, 3) !== 'ID3') return 0;
    return 10 + syncsafe(header, 6) + ((header[5] ?? 0) & 0x10 ? 10 : 0);
};

const unsync = (bytes: Uint8Array): Uint8Array => {
    const out: number[] = [];
    for (let i = 0; i < bytes.length; i++) {
        const byte = bytes[i] ?? 0;
        out.push(byte);
        if (byte === 0xff && bytes[i + 1] === 0) i++;
    }
    return Uint8Array.from(out);
};

const terminator = (bytes: Uint8Array, from: number, wide: boolean): number => {
    const step = wide ? 2 : 1;
    for (let i = from; i + step <= bytes.length; i += step) {
        if (bytes[i] === 0 && (!wide || bytes[i + 1] === 0)) return i;
    }
    return bytes.length;
};

const textValues = (body: Uint8Array): string[] =>
    decodeText(body.subarray(1), body[0] ?? 0)
        .split('\0')
        .map((value) => value.trim())
        .filter(Boolean);

const readPicture = (body: Uint8Array, legacy: boolean): { type: number; cover: LocalCover } => {
    const encoding = body[0] ?? 0;
    let mime: string;
    let at: number;
    if (legacy) {
        const format = ascii(body, 1, 4).toLowerCase();
        mime = format === 'png' ? 'image/png' : 'image/jpeg';
        at = 4;
    } else {
        const end = terminator(body, 1, false);
        mime = ascii(body, 1, end) || 'image/jpeg';
        at = end + 1;
    }
    const type = body[at] ?? 0;
    const wide = encoding === 1 || encoding === 2;
    at = terminator(body, at + 1, wide) + (wide ? 2 : 1);
    return { type, cover: { mime: mime.includes('/') ? mime : `image/${mime}`, data: body.slice(at) } };
};

const frameSize = (bytes: Uint8Array, at: number, version: number): number => {
    if (version === 2) return uint24be(bytes, at + 3);
    return version === 4 ? syncsafe(bytes, at + 4) : uint32be(bytes, at + 4);
};

const frameBody = (raw: Uint8Array, version: number, flags: number): Uint8Array => {
    if (version !== 4) return raw;
    const data = flags & 0x01 ? raw.subarray(4) : raw;
    return flags & 0x02 ? unsync(data) : data;
};

const readFrames = (tag: Uint8Array, version: number): Map<string, Uint8Array[]> => {
    const frames = new Map<string, Uint8Array[]>();
    const headerSize = version === 2 ? 6 : 10;
    const idLength = version === 2 ? 3 : 4;
    let at = 0;
    while (at + headerSize <= tag.length) {
        const rawId = ascii(tag, at, at + idLength);
        if (!/^[A-Z0-9]+$/.test(rawId)) break;
        const size = frameSize(tag, at, version);
        const flags = version === 2 ? 0 : (tag[at + 9] ?? 0);
        const body = frameBody(tag.subarray(at + headerSize, at + headerSize + size), version, flags);
        const id = FRAMES[rawId] ?? rawId;
        frames.set(id, [...(frames.get(id) ?? []), body]);
        at += headerSize + size;
    }
    return frames;
};

export const parseId3 = (bytes: Uint8Array): LocalTags => {
    const tags = emptyTags();
    const version = bytes[3] ?? 0;
    const flags = bytes[5] ?? 0;
    if (ascii(bytes, 0, 3) !== 'ID3' || version < 2 || version > 4) return tags;
    let body = bytes.subarray(10, 10 + syncsafe(bytes, 6));
    if (version < 4 && flags & 0x80) body = unsync(body);
    if (flags & 0x40 && version > 2) {
        const extended = version === 4 ? syncsafe(body, 0) : uint32be(body, 0) + 4;
        body = body.subarray(extended);
    }
    const frames = readFrames(body, version);
    const text = (id: string) => {
        const frame = frames.get(id)?.[0];
        return frame ? textValues(frame) : [];
    };
    const first = (id: string) => text(id)[0] ?? null;
    tags.title = first('TIT2');
    tags.artists = splitArtists(text('TPE1'));
    tags.album = first('TALB');
    tags.albumArtist = first('TPE2');
    tags.date = first('TDRC') ?? first('TYER');
    tags.trackNumber = leadingNumber(first('TRCK'));
    tags.discNumber = leadingNumber(first('TPOS'));
    tags.isrc = first('TSRC');
    tags.duration = (Number(first('TLEN')) || 0) / 1000;
    const pictures = (frames.get('APIC') ?? []).map((frame) => readPicture(frame, version === 2));
    tags.cover = (pictures.find((picture) => picture.type === FRONT_COVER) ?? pictures[0])?.cover ?? null;
    return tags;
};
