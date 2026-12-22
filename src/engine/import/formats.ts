import type { PlaylistEntry } from './types';

const MAX_XML_LENGTH = 10 * 1024 * 1024;

export type PlaylistFormat = 'jspf' | 'xspf' | 'xml' | 'm3u';

interface JspfTrack {
    title?: unknown;
    creator?: unknown;
    album?: unknown;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export const parseJspf = (input: string): PlaylistEntry[] => {
    let data: { playlist?: { track?: unknown } };
    try {
        data = JSON.parse(input) as typeof data;
    } catch (error) {
        throw new Error(`Failed to parse JSPF: ${error instanceof Error ? error.message : String(error)}`, {
            cause: error,
        });
    }
    const tracks = data?.playlist?.track;
    if (!Array.isArray(tracks)) throw new Error('Failed to parse JSPF: missing playlist or track array');
    return (tracks as JspfTrack[]).map((t) => ({
        title: text(t?.title),
        artist: text(t?.creator),
        album: text(t?.album),
    }));
};

const parseXmlDocument = (input: string, label: string): Document => {
    if (!input || input.length > MAX_XML_LENGTH) throw new Error(`Invalid ${label} content`);
    if (input.includes('<!ENTITY') || input.includes('<!DOCTYPE')) {
        throw new Error(`${label} content contains potentially dangerous declarations`);
    }
    return new DOMParser().parseFromString(input, 'application/xml');
};

const childText = (element: Element, ...names: string[]): string => {
    for (const name of names) {
        const value = element.getElementsByTagName(name)[0]?.textContent;
        if (value) return value;
    }
    return '';
};

export const parseXspf = (input: string): PlaylistEntry[] =>
    [...parseXmlDocument(input, 'XSPF').getElementsByTagName('track')].map((el) => ({
        title: childText(el, 'title'),
        artist: childText(el, 'creator'),
        album: childText(el, 'album'),
    }));

export const parseXmlPlaylist = (input: string): PlaylistEntry[] => {
    const doc = parseXmlDocument(input, 'XML');
    const found = ['track', 'song', 'item'].map((tag) => doc.getElementsByTagName(tag)).find((list) => list.length);
    return [...(found ?? [])].map((el) => ({
        title: childText(el, 'title', 'name'),
        artist: childText(el, 'artist', 'creator', 'performer'),
        album: childText(el, 'album'),
    }));
};

export const parseM3u = (input: string): PlaylistEntry[] => {
    const entries: PlaylistEntry[] = [];
    let pending: PlaylistEntry | null = null;
    for (const line of input.trim().split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#EXTM3U')) continue;
        if (trimmed.startsWith('#EXTINF:')) {
            const match = trimmed.match(/#EXTINF:(-?\d+)?,(.+)/);
            if (!match) continue;
            const parts = (match[2] ?? '').split(' - ');
            pending =
                parts.length > 1
                    ? { title: parts.slice(1).join(' - '), artist: parts[0] ?? '', album: '' }
                    : { title: match[2] ?? '', artist: '', album: '' };
        } else if (!trimmed.startsWith('#') && pending) {
            entries.push(pending);
            pending = null;
        }
    }
    return entries;
};

export const PLAYLIST_PARSERS: Record<PlaylistFormat, (input: string) => PlaylistEntry[]> = {
    jspf: parseJspf,
    xspf: parseXspf,
    xml: parseXmlPlaylist,
    m3u: parseM3u,
};

export const IMPORT_ACCEPT: Record<PlaylistFormat | 'csv', string> = {
    csv: '.csv,.tsv,.txt,text/csv,text/plain,application/vnd.ms-excel',
    jspf: '.json,.jspf',
    xspf: '.xspf,.xml',
    xml: '.xml',
    m3u: '.m3u,.m3u8',
};
