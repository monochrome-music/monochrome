// Shows what the listener is actually being served: the format is sniffed from
// the first bytes of the stream rather than taken from catalog metadata.

import { PLAYBACK_SOURCES, sourceKeyForProvider } from './alt-source.js';
import { escapeHtml } from './utils.js';

const probeCache = new Map();

function parseHead(bytes) {
    const ascii = (from, len) => String.fromCharCode(...bytes.slice(from, from + len));
    if (ascii(0, 4) === 'fLaC' && bytes.length >= 22) {
        // STREAMINFO follows the 4-byte block header at offset 4.
        const sampleRateHz = (bytes[18] << 12) | (bytes[19] << 4) | (bytes[20] >> 4);
        const channels = ((bytes[20] >> 1) & 0x7) + 1;
        const bitDepth = (((bytes[20] & 0x1) << 4) | (bytes[21] >> 4)) + 1;
        return { codec: 'flac', lossless: true, sampleRateHz, channels, bitDepth };
    }
    if (ascii(4, 4) === 'ftyp') return { codec: 'aac', lossless: false };
    if (ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) {
        return { codec: 'mp3', lossless: false };
    }
    if (ascii(0, 4) === 'OggS') return { codec: 'ogg', lossless: false };
    return null;
}

/** Fetches the first 42 bytes of a direct stream and reads its real format. */
export async function probeStream(url, cacheKey = url) {
    if (!url || !/^https?:/.test(url)) return null;
    if (probeCache.has(cacheKey)) return probeCache.get(cacheKey);
    const request = (async () => {
        try {
            const res = await fetch(url, { headers: { Range: 'bytes=0-41' } });
            if (!res.ok) return null;
            const bytes = new Uint8Array(await res.arrayBuffer()).slice(0, 42);
            const bitrate = Number(res.headers.get('X-Bitrate')) || null;
            const parsed = parseHead(bytes);
            return parsed ? { ...parsed, bitrateKbps: parsed.lossless ? null : bitrate } : null;
        } catch {
            return null;
        }
    })();
    probeCache.set(cacheKey, request);
    const result = await request;
    if (!result) probeCache.delete(cacheKey);
    return result;
}

const khz = (hz) => {
    const k = hz / 1000;
    return Number.isInteger(k) ? String(k) : k.toFixed(1);
};

export function servedLabel(info) {
    if (!info) return '';
    const codec = String(info.codec || '').toLowerCase();
    if (codec === 'flac' || (info.lossless && !codec)) {
        return info.bitDepth && info.sampleRateHz ? `FLAC ${info.bitDepth}/${khz(info.sampleRateHz)}` : 'FLAC';
    }
    const name = codec.includes('aac') || codec.includes('mp4') ? 'AAC' : codec ? codec.toUpperCase() : 'LOSSY';
    return info.bitrateKbps ? `${name} ${info.bitrateKbps}` : name;
}

export function servedDetails(info) {
    const source = PLAYBACK_SOURCES[sourceKeyForProvider(info?.provider)];
    const rows = [['Source', source ? source.name : 'unknown']];
    const codec = String(info?.codec || '').toLowerCase();
    if (codec === 'flac' || info?.lossless) {
        rows.push(['Format', 'FLAC (lossless)']);
        if (info?.bitDepth) rows.push(['Bit depth', `${info.bitDepth}-bit`]);
        if (info?.sampleRateHz) rows.push(['Sample rate', `${khz(info.sampleRateHz)} kHz`]);
    } else {
        rows.push(['Format', `${servedLabel({ ...info, bitrateKbps: null })} (lossy)`]);
        if (info?.bitrateKbps) rows.push(['Bitrate', `${info.bitrateKbps} kbps`]);
    }
    if (info?.channels)
        rows.push(['Channels', info.channels === 2 ? 'Stereo' : info.channels === 1 ? 'Mono' : String(info.channels)]);
    if (info?.fellBack) rows.push(['Note', 'Switched here after the preferred source failed']);
    return rows;
}

export function servedBadgeHTML(info) {
    const label = servedLabel(info);
    if (!label) return '';
    const tooltip = servedDetails(info)
        .map(
            ([k, v]) => `<div class="stream-info-row"><span>${escapeHtml(k)}</span><span>${escapeHtml(v)}</span></div>`
        )
        .join('');
    return `<span class="quality-badge quality-hires served-quality-badge" tabindex="0" role="button" aria-label="${escapeHtml(
        `Playing ${label} from ${PLAYBACK_SOURCES[sourceKeyForProvider(info.provider)]?.name || 'unknown'}`
    )}" data-stream-info="${escapeHtml(tooltip)}">${escapeHtml(label)}</span>`;
}
