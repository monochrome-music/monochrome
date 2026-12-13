const SEEK_TABLE = 3;
const VORBIS_COMMENT = 4;
const PICTURE = 6;
const STRIPPED = new Set([SEEK_TABLE, VORBIS_COMMENT, PICTURE]);
const VENDOR = 'Monochrome';
const COMMENT_BLOCK_SIZE = 1024;

interface FlacBlock {
    type: number;
    offset: number;
    size: number;
}

const isFlac = (bytes: Uint8Array) =>
    bytes.length >= 4 && bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43;

const parseBlocks = (bytes: Uint8Array): { blocks: FlacBlock[]; audioOffset: number } => {
    const blocks: FlacBlock[] = [];
    let offset = 4;
    for (;;) {
        if (offset + 4 > bytes.length) throw new Error('Truncated FLAC metadata');
        const header = bytes[offset] ?? 0;
        const type = header & 0x7f;
        const size = ((bytes[offset + 1] ?? 0) << 16) | ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
        if (type === 127 || offset + 4 + size > bytes.length) throw new Error('Invalid FLAC metadata block');
        blocks.push({ type, offset: offset + 4, size });
        offset += 4 + size;
        if (header & 0x80) return { blocks, audioOffset: offset };
    }
};

const emptyVorbisComment = (): Uint8Array => {
    const vendor = new TextEncoder().encode(VENDOR);
    const block = new Uint8Array(Math.max(COMMENT_BLOCK_SIZE, 8 + vendor.length));
    const view = new DataView(block.buffer);
    view.setUint32(0, vendor.length, true);
    block.set(vendor, 4);
    view.setUint32(4 + vendor.length, 0, true);
    return block;
};

const writeHeader = (target: Uint8Array, offset: number, type: number, size: number) => {
    target[offset] = type;
    target[offset + 1] = (size >> 16) & 0xff;
    target[offset + 2] = (size >> 8) & 0xff;
    target[offset + 3] = size & 0xff;
};

export const stripFlacMetadata = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => {
    if (!isFlac(bytes)) throw new Error('Not a valid FLAC file');
    const { blocks, audioOffset } = parseBlocks(bytes);
    if (blocks[0]?.type !== 0) throw new Error('FLAC file missing STREAMINFO block');
    const kept = blocks.filter((block) => !STRIPPED.has(block.type));
    const comment = emptyVorbisComment();
    const audioSize = bytes.length - audioOffset;
    const total = 4 + kept.reduce((sum, block) => sum + 4 + block.size, 0) + 4 + comment.length + audioSize;
    const output = new Uint8Array(total);
    output.set(bytes.subarray(0, 4));
    let offset = 4;
    for (const block of kept) {
        writeHeader(output, offset, block.type, block.size);
        output.set(bytes.subarray(block.offset, block.offset + block.size), offset + 4);
        offset += 4 + block.size;
    }
    writeHeader(output, offset, 0x80 | VORBIS_COMMENT, comment.length);
    output.set(comment, offset + 4);
    offset += 4 + comment.length;
    output.set(bytes.subarray(audioOffset), offset);
    return output;
};

export const rebuildFlacWithoutMetadata = async (blob: Blob): Promise<Blob> => {
    try {
        return new Blob([stripFlacMetadata(new Uint8Array(await blob.arrayBuffer()))], { type: 'audio/flac' });
    } catch {
        return blob;
    }
};
