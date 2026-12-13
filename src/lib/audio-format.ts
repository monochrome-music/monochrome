type AudioFormat = 'flac' | 'ogg' | 'mp4' | 'mp3' | 'm3u8' | 'ts';

const matches = (view: DataView, offset: number, bytes: readonly number[]): boolean =>
    view.byteLength >= offset + bytes.length && bytes.every((byte, i) => view.getUint8(offset + i) === byte);

const MIME_FORMATS: Readonly<Record<string, AudioFormat>> = {
    'audio/flac': 'flac',
    'audio/ogg': 'ogg',
    'audio/mp4': 'mp4',
    'audio/x-m4a': 'mp4',
    'audio/mp3': 'mp3',
    'audio/mpeg': 'mp3',
};

export const detectAudioFormat = (view: DataView, mimeType = ''): AudioFormat | null => {
    if (matches(view, 0, [0x66, 0x4c, 0x61, 0x43])) return 'flac';
    if (matches(view, 0, [0x4f, 0x67, 0x67, 0x53])) return 'ogg';
    if (matches(view, 4, [0x66, 0x74, 0x79, 0x70])) return 'mp4';
    if (matches(view, 0, [0x49, 0x44, 0x33])) return 'mp3';
    if (view.byteLength >= 2 && view.getUint8(0) === 0xff && (view.getUint8(1) & 0xe0) === 0xe0) return 'mp3';
    if (matches(view, 0, [0x23, 0x45, 0x58, 0x54, 0x4d, 0x33, 0x55])) return 'm3u8';
    if (view.byteLength > 188 && view.getUint8(0) === 0x47 && view.getUint8(188) === 0x47) return 'ts';
    return MIME_FORMATS[mimeType] ?? null;
};

export const imageMimeType = (data: Uint8Array): 'image/jpeg' | 'image/png' =>
    data.length >= 8 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47
        ? 'image/png'
        : 'image/jpeg';
