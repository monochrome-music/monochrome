import { parseCsv } from '@/lib/csv';
import { parseExplicit } from '@/lib/track-version';

const HEADER_ALIASES = {
    track: ['track name', 'title', 'song', 'name', 'track', 'track title'],
    artist: ['artist name(s)', 'artist name', 'artist', 'artists', 'creator', 'artist names'],
    album: ['album', 'album name'],
    type: ['type', 'category', 'kind'],
    isrc: ['isrc', 'isrc code'],
    playlistName: ['playlist name', 'playlist', 'playlist title'],
    explicit: ['explicit', 'is explicit', 'explicit content', 'explicit lyrics', 'parental advisory', 'advisory'],
} as const;

type Column = keyof typeof HEADER_ALIASES;
type Columns = Partial<Record<Column, number>>;

export type CsvFormat = 'library' | 'artists' | 'playlist' | 'unknown';
type CsvItemType = 'track' | 'album' | 'artist';

export interface CsvItem {
    type: CsvItemType;
    title: string;
    artist: string;
    album: string;
    isrc: string;
    explicit: boolean | null;
    playlistName: string;
    favorite: boolean;
}

interface CsvDocument {
    format: CsvFormat;
    headers: string[];
    usable: boolean;
    items: CsvItem[];
}

const normalizeHeader = (header: string): string =>
    header
        .replace(/^\u{FEFF}/u, '')
        .toLowerCase()
        .trim()
        .replace(/[_\s]+/g, ' ');

const mapCsvHeaders = (headers: readonly string[]): Columns => {
    const columns: Columns = {};
    headers.forEach((header, index) => {
        const normalized = normalizeHeader(header);
        const column = (Object.keys(HEADER_ALIASES) as Column[]).find((key) =>
            (HEADER_ALIASES[key] as readonly string[]).includes(normalized)
        );
        if (column) columns[column] = index;
    });
    return columns;
};

const detectFormat = (columns: Columns): CsvFormat => {
    const hasTrack = columns.track !== undefined;
    const hasArtist = columns.artist !== undefined;
    if (hasTrack && hasArtist) return 'library';
    if (hasArtist) return 'artists';
    return 'playlist';
};

const TYPE_VALUES: Record<string, CsvItemType> = {
    album: 'album',
    'favorite album': 'album',
    artist: 'artist',
    'favorite artist': 'artist',
    favorite: 'track',
    'favorite track': 'track',
    track: 'track',
    playlist: 'track',
};

const inferType = (typeValue: string, title: string, artist: string, album: string): CsvItemType => {
    const explicit = TYPE_VALUES[typeValue];
    if (explicit) return explicit;
    if (title && artist) return 'track';
    if (title && album && title === album) return 'album';
    if (album && artist && !title) return 'album';
    if (artist && !title && !album) return 'artist';
    return 'track';
};

const DELIMITERS = [',', ';', '\t'];

const detectDelimiter = (text: string): string => {
    const header = text.slice(0, text.search(/[\r\n]|$/));
    const width = (delimiter: string) => parseCsv(header, delimiter)[0]?.length ?? 0;
    return DELIMITERS.reduce((best, delimiter) => (width(delimiter) > width(best) ? delimiter : best));
};

export const readCsvDocument = (text: string): CsvDocument => {
    const source = text.trim().replace(/^sep=.[^\S\r\n]*\r?\n/i, '');
    const rows = parseCsv(source, detectDelimiter(source));
    const [header, ...body] = rows;
    const headers = (header ?? []).map((name) => name.trim()).filter(Boolean);
    const columns = mapCsvHeaders(header ?? []);
    const usable = columns.artist !== undefined || columns.isrc !== undefined;
    if (!body.length) return { format: 'unknown', headers, usable, items: [] };
    const cell = (row: string[], column: Column): string => {
        const index = columns[column];
        return index === undefined ? '' : (row[index] ?? '').trim();
    };
    const items = body
        .filter((row) => row.some((value) => value.trim()))
        .map((row): CsvItem => {
            const title = cell(row, 'track');
            const artist = cell(row, 'artist');
            const album = cell(row, 'album');
            const typeValue = cell(row, 'type').toLowerCase();
            return {
                type: inferType(typeValue, title, artist, album),
                title,
                artist,
                album,
                isrc: cell(row, 'isrc'),
                explicit: parseExplicit(cell(row, 'explicit')),
                playlistName: cell(row, 'playlistName'),
                favorite: typeValue.includes('favorite'),
            };
        });
    return { format: detectFormat(columns), headers, usable, items };
};
