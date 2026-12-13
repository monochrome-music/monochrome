export type ReadBytes = (offset: number, length: number) => Promise<Uint8Array>;

export const blobReader =
    (blob: Blob): ReadBytes =>
    async (offset, length) =>
        new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer());

export const bytesReader =
    (bytes: Uint8Array): ReadBytes =>
    (offset, length) =>
        Promise.resolve(bytes.subarray(offset, offset + length));

export const ascii = (bytes: Uint8Array, start = 0, end = bytes.length): string =>
    String.fromCharCode(...bytes.subarray(start, end));

export const uint32be = (bytes: Uint8Array, at: number): number =>
    ((bytes[at] ?? 0) * 0x1000000 +
        (((bytes[at + 1] ?? 0) << 16) | ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0))) >>>
    0;

export const uint32le = (bytes: Uint8Array, at: number): number =>
    ((bytes[at + 3] ?? 0) * 0x1000000 +
        (((bytes[at + 2] ?? 0) << 16) | ((bytes[at + 1] ?? 0) << 8) | (bytes[at] ?? 0))) >>>
    0;

export const uint24be = (bytes: Uint8Array, at: number): number =>
    ((bytes[at] ?? 0) << 16) | ((bytes[at + 1] ?? 0) << 8) | (bytes[at + 2] ?? 0);

export const syncsafe = (bytes: Uint8Array, at: number): number =>
    (((bytes[at] ?? 0) & 0x7f) << 21) |
    (((bytes[at + 1] ?? 0) & 0x7f) << 14) |
    (((bytes[at + 2] ?? 0) & 0x7f) << 7) |
    ((bytes[at + 3] ?? 0) & 0x7f);

const utf8 = new TextDecoder('utf-8');
const latin1 = new TextDecoder('latin1');

export const decodeUtf8 = (bytes: Uint8Array): string => utf8.decode(bytes);

export const decodeText = (bytes: Uint8Array, encoding: number): string => {
    if (encoding === 0) return latin1.decode(bytes);
    if (encoding === 3) return utf8.decode(bytes);
    if (encoding === 2) return new TextDecoder('utf-16be').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    return new TextDecoder('utf-16le', { ignoreBOM: false }).decode(bytes);
};
