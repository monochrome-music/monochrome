import { ascii, decodeUtf8, uint24be, uint32be, uint32le, type ReadBytes } from './bytes';
import { emptyTags, leadingNumber, splitArtists, type LocalCover, type LocalTags } from './types';

const STREAMINFO = 0;
const VORBIS_COMMENT = 4;
const PICTURE = 6;
const FRONT_COVER = 3;

const readVorbisComments = (block: Uint8Array): Map<string, string[]> => {
    const fields = new Map<string, string[]>();
    let at = 4 + uint32le(block, 0);
    const count = uint32le(block, at);
    at += 4;
    for (let i = 0; i < count && at + 4 <= block.length; i++) {
        const length = uint32le(block, at);
        const entry = decodeUtf8(block.subarray(at + 4, at + 4 + length));
        at += 4 + length;
        const split = entry.indexOf('=');
        if (split < 1) continue;
        const key = entry.slice(0, split).toUpperCase();
        fields.set(key, [...(fields.get(key) ?? []), entry.slice(split + 1)]);
    }
    return fields;
};

const readPicture = (block: Uint8Array): { type: number; cover: LocalCover } => {
    const type = uint32be(block, 0);
    const mimeLength = uint32be(block, 4);
    const mime = ascii(block, 8, 8 + mimeLength);
    let at = 8 + mimeLength;
    at += 4 + uint32be(block, at) + 16;
    const length = uint32be(block, at);
    return { type, cover: { mime: mime || 'image/jpeg', data: block.slice(at + 4, at + 4 + length) } };
};

const streamDuration = (block: Uint8Array): number => {
    const sampleRate = ((block[10] ?? 0) << 12) | ((block[11] ?? 0) << 4) | ((block[12] ?? 0) >> 4);
    const samples = ((block[13] ?? 0) & 0x0f) * 0x100000000 + uint32be(block, 14);
    return sampleRate ? samples / sampleRate : 0;
};

const applyComments = (tags: LocalTags, fields: Map<string, string[]>): void => {
    const first = (key: string) => fields.get(key)?.[0]?.trim() || null;
    tags.title = first('TITLE');
    tags.artists = splitArtists(fields.get('ARTIST') ?? []);
    tags.album = first('ALBUM');
    tags.albumArtist = first('ALBUMARTIST') ?? first('ALBUM ARTIST');
    tags.date = first('DATE') ?? first('YEAR');
    tags.trackNumber = leadingNumber(first('TRACKNUMBER'));
    tags.discNumber = leadingNumber(first('DISCNUMBER'));
    tags.isrc = first('ISRC');
};

export const readFlacTags = async (read: ReadBytes, start: number): Promise<LocalTags> => {
    const tags = emptyTags();
    let at = start + 4;
    let coverType = -1;
    for (;;) {
        const header = await read(at, 4);
        if (header.length < 4) break;
        const last = ((header[0] ?? 0) & 0x80) !== 0;
        const type = (header[0] ?? 0) & 0x7f;
        const length = uint24be(header, 1);
        at += 4;
        if (type === STREAMINFO) tags.duration = streamDuration(await read(at, length));
        else if (type === VORBIS_COMMENT) applyComments(tags, readVorbisComments(await read(at, length)));
        else if (type === PICTURE && coverType !== FRONT_COVER) {
            const picture = readPicture(await read(at, length));
            if (coverType < 0 || picture.type === FRONT_COVER) {
                tags.cover = picture.cover;
                coverType = picture.type;
            }
        }
        at += length;
        if (last) break;
    }
    return tags;
};
