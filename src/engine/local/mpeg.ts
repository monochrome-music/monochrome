import { ascii, uint32be } from './bytes';

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES = [44100, 48000, 32000];

interface FrameHeader {
    offset: number;
    mpeg1: boolean;
    mono: boolean;
    bitrate: number;
    sampleRate: number;
}

const parseHeader = (bytes: Uint8Array, at: number): FrameHeader | null => {
    const b1 = bytes[at + 1] ?? 0;
    const b2 = bytes[at + 2] ?? 0;
    if (bytes[at] !== 0xff || (b1 & 0xe0) !== 0xe0 || ((b1 >> 1) & 0x03) !== 1) return null;
    const version = (b1 >> 3) & 0x03;
    const bitrateIndex = b2 >> 4;
    const rateIndex = (b2 >> 2) & 0x03;
    if (version === 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return null;
    const mpeg1 = version === 3;
    const divisor = mpeg1 ? 1 : version === 2 ? 2 : 4;
    return {
        offset: at,
        mpeg1,
        mono: (bytes[at + 3] ?? 0) >> 6 === 3,
        bitrate: ((mpeg1 ? BITRATES_V1 : BITRATES_V2)[bitrateIndex] ?? 0) * 1000,
        sampleRate: (SAMPLE_RATES[rateIndex] ?? 0) / divisor,
    };
};

const vbrFrames = (bytes: Uint8Array, header: FrameHeader): number | null => {
    const side = header.mpeg1 ? (header.mono ? 17 : 32) : header.mono ? 9 : 17;
    const xing = header.offset + 4 + side;
    const tag = ascii(bytes, xing, xing + 4);
    if ((tag === 'Xing' || tag === 'Info') && uint32be(bytes, xing + 4) & 0x01) return uint32be(bytes, xing + 8);
    const vbri = header.offset + 36;
    if (ascii(bytes, vbri, vbri + 4) === 'VBRI') return uint32be(bytes, vbri + 14);
    return null;
};

export const mpegDuration = (bytes: Uint8Array, audioStart: number, fileSize: number): number => {
    for (let at = 0; at + 4 <= bytes.length; at++) {
        const header = parseHeader(bytes, at);
        if (!header) continue;
        const frames = vbrFrames(bytes, header);
        if (frames !== null) return (frames * (header.mpeg1 ? 1152 : 576)) / header.sampleRate;
        return ((fileSize - audioStart - at) * 8) / header.bitrate;
    }
    return 0;
};
