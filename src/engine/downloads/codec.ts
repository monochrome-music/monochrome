import { detectAudioFormat } from '@/lib/audio-format';

const HEAD_BYTES = 4096;
const MAX_MOOV_BYTES = 32 * 1024 * 1024;
const STSD_ENTRY_TYPE = 16;
const DFLA_BLOCKS = 8;
const STREAMINFO_BYTES = 34;
const PCM_TAGS = new Set(['RIFF', 'FORM']);
const PCM_TYPES = new Set(['WAVE', 'AIFF', 'AIFC']);

interface Box {
    type: string;
    start: number;
    body: number;
    end: number;
}

const ascii = (bytes: Uint8Array, offset: number, length = 4): string =>
    String.fromCharCode(...bytes.subarray(offset, offset + length));

const indexOfTag = (bytes: Uint8Array, tag: string, from = 0): number => {
    const codes = [...tag].map((char) => char.charCodeAt(0));
    for (let i = from; i <= bytes.length - codes.length; i++) {
        if (codes.every((code, j) => bytes[i + j] === code)) return i;
    }
    return -1;
};

const topLevelBoxes = async (blob: Blob): Promise<Box[]> => {
    const boxes: Box[] = [];
    let start = 0;
    while (start + 8 <= blob.size) {
        const head = new Uint8Array(await blob.slice(start, start + 16).arrayBuffer());
        const view = new DataView(head.buffer);
        const short = view.getUint32(0);
        const wide = short === 1 && head.length === 16;
        const size = wide ? Number(view.getBigUint64(8)) : short === 0 ? blob.size - start : short;
        const header = wide ? 16 : 8;
        if (size < header) break;
        boxes.push({ type: ascii(head, 4), start, body: start + header, end: Math.min(blob.size, start + size) });
        start += size;
    }
    return boxes;
};

const readMoov = async (blob: Blob, boxes: readonly Box[]): Promise<Uint8Array | null> => {
    const moov = boxes.find((box) => box.type === 'moov');
    if (!moov || moov.end - moov.body > MAX_MOOV_BYTES) return null;
    return new Uint8Array(await blob.slice(moov.body, moov.end).arrayBuffer());
};

const LOSSLESS_ENTRIES = new Set(['fLaC', 'alac']);

const sampleEntries = (moov: Uint8Array): string[] => {
    const entries: string[] = [];
    for (let at = indexOfTag(moov, 'stsd'); at >= 0; at = indexOfTag(moov, 'stsd', at + 4)) {
        if (at + STSD_ENTRY_TYPE + 4 <= moov.length) entries.push(ascii(moov, at + STSD_ENTRY_TYPE));
    }
    return entries;
};

export type LosslessKind = 'flac' | 'flac-mp4' | 'flac-ogg' | 'alac' | 'pcm';

export const losslessKind = async (blob: Blob): Promise<LosslessKind | null> => {
    const head = new Uint8Array(await blob.slice(0, HEAD_BYTES).arrayBuffer());
    const format = detectAudioFormat(new DataView(head.buffer));
    if (format === 'flac') return 'flac';
    if (format === 'ogg') return indexOfTag(head.subarray(0, 128), '\x7fFLAC') >= 0 ? 'flac-ogg' : null;
    if (PCM_TAGS.has(ascii(head, 0)) && PCM_TYPES.has(ascii(head, 8))) return 'pcm';
    if (format !== 'mp4') return null;
    const moov = await readMoov(blob, await topLevelBoxes(blob));
    const entry = moov && sampleEntries(moov).find((type) => LOSSLESS_ENTRIES.has(type));
    if (!entry) return null;
    return entry === 'alac' ? 'alac' : 'flac-mp4';
};

const isFrameSync = (bytes: Uint8Array): boolean => bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xfe) === 0xf8;

export const remuxFlacFromMp4 = async (blob: Blob): Promise<Blob | null> => {
    const boxes = await topLevelBoxes(blob);
    const moov = await readMoov(blob, boxes);
    if (!moov || sampleEntries(moov).length !== 1) return null;
    const dfla = indexOfTag(moov, 'dfLa');
    if (dfla < 0) return null;
    const info = dfla + DFLA_BLOCKS;
    const size = ((moov[info + 1] ?? 0) << 16) | ((moov[info + 2] ?? 0) << 8) | (moov[info + 3] ?? 0);
    if (((moov[info] ?? 0) & 0x7f) !== 0 || size !== STREAMINFO_BYTES) return null;
    const header = new Uint8Array(4 + 4 + STREAMINFO_BYTES);
    header.set([0x66, 0x4c, 0x61, 0x43, 0x80, 0, 0, STREAMINFO_BYTES]);
    header.set(moov.subarray(info + 4, info + 4 + STREAMINFO_BYTES), 8);
    const media = boxes.filter((box) => box.type === 'mdat' && box.end > box.body);
    if (!media.length) return null;
    for (const box of media) {
        const sync = new Uint8Array(await blob.slice(box.body, box.body + 2).arrayBuffer());
        if (!isFrameSync(sync)) return null;
    }
    return new Blob([header, ...media.map((box) => blob.slice(box.body, box.end))], { type: 'audio/flac' });
};
