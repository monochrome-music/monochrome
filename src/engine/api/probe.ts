import type { StreamProbe } from '../types';

type HeadInfo = Pick<StreamProbe, 'codec' | 'lossless'> &
    Partial<Pick<StreamProbe, 'sampleRateHz' | 'channels' | 'bitDepth'>>;

const PROBE_BYTES = 42;
const cache = new Map<string, Promise<StreamProbe | null>>();

const parseHead = (bytes: Uint8Array): HeadInfo | null => {
    const ascii = (from: number, length: number) => String.fromCharCode(...bytes.slice(from, from + length));
    const at = (i: number) => bytes[i] ?? 0;
    if (ascii(0, 4) === 'fLaC' && bytes.length >= 22) {
        return {
            codec: 'flac',
            lossless: true,
            sampleRateHz: (at(18) << 12) | (at(19) << 4) | (at(20) >> 4),
            channels: ((at(20) >> 1) & 0x7) + 1,
            bitDepth: (((at(20) & 0x1) << 4) | (at(21) >> 4)) + 1,
        };
    }
    if (ascii(4, 4) === 'ftyp') return { codec: 'aac', lossless: false };
    if (ascii(0, 3) === 'ID3' || (at(0) === 0xff && (at(1) & 0xe0) === 0xe0)) return { codec: 'mp3', lossless: false };
    if (ascii(0, 4) === 'OggS') return { codec: 'ogg', lossless: false };
    return null;
};

const parseStreamHead = (bytes: Uint8Array, headers?: Headers): StreamProbe | null => {
    const head = parseHead(bytes);
    if (!head) return null;
    const bitrate = Number(headers?.get('X-Bitrate')) || null;
    return {
        sampleRateHz: null,
        channels: null,
        bitDepth: null,
        ...head,
        bitrateKbps: head.lossless ? null : bitrate,
        source: headers?.get('X-Source') || null,
    };
};

export const probeStream = (url: string, cacheKey = url): Promise<StreamProbe | null> => {
    if (!/^https?:/.test(url)) return Promise.resolve(null);
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    const request = (async () => {
        try {
            const response = await fetch(url, { headers: { Range: `bytes=0-${PROBE_BYTES - 1}` } });
            if (!response.ok) return null;
            const bytes = new Uint8Array(await response.arrayBuffer()).slice(0, PROBE_BYTES);
            return parseStreamHead(bytes, response.headers);
        } catch {
            return null;
        }
    })();
    cache.set(cacheKey, request);
    void request.then((result) => {
        if (!result) cache.delete(cacheKey);
    });
    return request;
};

const khz = (hz: number) => {
    const k = hz / 1000;
    return Number.isInteger(k) ? String(k) : k.toFixed(1);
};

export const servedLabel = (info: StreamProbe | null): string => {
    if (!info) return '';
    if (info.codec === 'flac') {
        return info.bitDepth && info.sampleRateHz ? `FLAC ${info.bitDepth}/${khz(info.sampleRateHz)}` : 'FLAC';
    }
    const name = info.codec === 'aac' ? 'AAC' : info.codec.toUpperCase();
    return info.bitrateKbps ? `${name} ${info.bitrateKbps}` : name;
};

export const servedDetails = (info: StreamProbe): [label: string, value: string][] => {
    const rows: [string, string][] = [['Source', info.source || 'Auto']];
    if (info.lossless) {
        rows.push(['Format', 'FLAC (lossless)']);
        if (info.bitDepth) rows.push(['Bit depth', `${info.bitDepth}-bit`]);
        if (info.sampleRateHz) rows.push(['Sample rate', `${khz(info.sampleRateHz)} kHz`]);
    } else {
        rows.push(['Format', `${servedLabel({ ...info, bitrateKbps: null })} (lossy)`]);
        if (info.bitrateKbps) rows.push(['Bitrate', `${info.bitrateKbps} kbps`]);
    }
    if (info.channels) {
        rows.push(['Channels', info.channels === 2 ? 'Stereo' : info.channels === 1 ? 'Mono' : String(info.channels)]);
    }
    return rows;
};

export type QualityTier = 'hires' | 'lossless' | 'lossy';

export const qualityTier = (info: StreamProbe): QualityTier => {
    if (!info.lossless) return 'lossy';
    return (info.bitDepth ?? 16) > 16 || (info.sampleRateHz ?? 44100) > 48000 ? 'hires' : 'lossless';
};

export const channelLabel = (channels: number | null): string | null => {
    if (!channels) return null;
    if (channels === 1) return 'Mono';
    if (channels === 2) return 'Stereo';
    return `${channels} ch`;
};

export const pcmKbps = (info: StreamProbe): number | null =>
    info.lossless && info.bitDepth && info.sampleRateHz && info.channels
        ? Math.round((info.bitDepth * info.sampleRateHz * info.channels) / 1000)
        : null;

export const formatKhz = khz;
