import { parseCsv } from '@/lib/csv';
import type { TrackerArtist, TrackerEra, TrackerProject } from '../tracker-types';
import type { Track, TrackerInfo } from '../types';
import { RequestDeduper } from './cache';
import { isBlockedTrackerProject, isBlockedTrackerTrack } from './content-filter';
import { ApiError, NotFoundError } from './errors';
import { fetchWithRetry, getJson, type RequestOptions } from './http';

const ARTISTS_CSV_URL = 'https://artists.artistgrid.cx/artists.csv';
const TRACKER_API_BASE = 'https://trackerapi.artistgrid.cx/sh/';
const ASSETS_BASE_URL = 'https://assets.artistgrid.cx';
const AUDIO_EXTENSIONS = ['.mp3', '.m4a', '.flac', '.wav', '.ogg', '.aac'];

type ArtistImageFormat = 'jxl' | 'webp' | 'jpg';

interface RawTrackerSong {
    name?: { raw?: string; title?: string };
    notes?: string;
    track_length?: string;
    quality?: string;
    available_length?: string;
    links?: { url?: string }[];
}

interface RawTrackerEra {
    name: string;
    aka?: string[];
    cover_art?: string;
    description?: string;
    tracks?: RawTrackerSong[];
}

interface RawTrackerData {
    eras?: RawTrackerEra[];
    last_updated?: string;
}

const normalizeArtistName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

const trackerArtistImage = (name: string, format: ArtistImageFormat = 'jpg'): string =>
    `${ASSETS_BASE_URL}/${format}/${normalizeArtistName(name)}.${format}`;

const sheetIdOf = (url: string): string | null => {
    const match = url.match(/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return match?.[1] ?? (url.trim() || null);
};

const truthy = (value: string | undefined) => /^(true|yes|1)$/i.test((value ?? '').trim());

const deduper = new RequestDeduper();
let artistsCache: TrackerArtist[] | null = null;

const loadArtists = async (options: RequestOptions): Promise<TrackerArtist[]> => {
    const response = await fetchWithRetry(ARTISTS_CSV_URL, options);
    if (!response.ok) {
        throw new ApiError(`Request failed with status ${response.status}`, response.status, ARTISTS_CSV_URL);
    }
    const [headers = [], ...rows] = parseCsv(await response.text()).filter((r) => r.length > 1 || r[0]);
    return rows.flatMap((row) => {
        const record = Object.fromEntries(headers.map((header, i) => [header, row[i] ?? '']));
        const name = record.name ?? '';
        const sheetId = sheetIdOf(record.url ?? '');
        if (!name || !sheetId) return [];
        return [
            {
                name,
                sheetId,
                credit: record.credit ?? '',
                linksWork: truthy(record.links_work),
                updated: truthy(record.updated),
                best: truthy(record.best),
                image: trackerArtistImage(name),
            },
        ];
    });
};

export const getTrackerArtists = async ({ signal }: RequestOptions = {}): Promise<TrackerArtist[]> =>
    artistsCache ??
    deduper.run('artists', async (shared) => (artistsCache = await loadArtists({ signal: shared })), signal);

const parseDuration = (value: string | undefined): number => {
    if (!value || value === 'N/A') return 0;
    const [minutes, seconds, extra] = value.replace(/[^0-9:]/g, '').split(':');
    if (extra !== undefined || seconds === undefined) return 0;
    return (parseInt(minutes ?? '', 10) || 0) * 60 + (parseInt(seconds, 10) || 0);
};

const directAudioUrl = (url: string): string | null =>
    AUDIO_EXTENSIONS.some((ext) => url.toLowerCase().includes(ext)) ? url : null;

const eraSubtitle = (era: RawTrackerEra) => era.aka?.[0] || 'Unreleased';

const trackerTrackId = (sheetId: string, era: string, index: number): string => `tracker-${sheetId}-${era}-${index}`;

const toTrack = (song: RawTrackerSong, era: RawTrackerEra, artist: TrackerArtist, index: number): Track => {
    const link = song.links?.find((l) => typeof l.url === 'string' && l.url.trim())?.url?.trim() ?? '';
    const audioUrl = link ? directAudioUrl(link) : null;
    const quality = song.quality && song.quality !== 'Not Available' ? song.quality : '';
    const tracker: TrackerInfo = {
        sheetId: artist.sheetId,
        artistName: artist.name,
        era: era.name,
        timeline: eraSubtitle(era),
        description: song.notes ?? '',
        sourceUrl: link,
        category: quality || song.available_length || '',
        quality,
        availableLength: song.available_length ?? '',
    };
    const ref = { id: '', name: artist.name };
    return {
        kind: 'track',
        id: trackerTrackId(artist.sheetId, era.name, index),
        title: song.name?.title || song.name?.raw || 'Unknown',
        version: null,
        duration: parseDuration(song.track_length),
        explicit: false,
        isrc: null,
        artist: ref,
        artists: [ref],
        album: {
            id: `${artist.sheetId}/${era.name}`,
            title: era.name,
            cover: era.cover_art || null,
            releaseDate: null,
            label: null,
            copyright: null,
        },
        trackNumber: index + 1,
        discNumber: 1,
        unavailable: !audioUrl,
        audioQuality: 'HIGH',
        recordingId: null,
        copyrights: [],
        source: { type: 'tracker', audioUrl, tracker },
    };
};

const toEra = (era: RawTrackerEra, artist: TrackerArtist): TrackerEra => ({
    name: era.name,
    aliases: era.aka ?? [],
    cover: era.cover_art || null,
    description: era.description ?? '',
    timeline: eraSubtitle(era),
    tracks: (era.tracks ?? [])
        .map((song, i) => toTrack(song, era, artist, i))
        .filter((t) => !isBlockedTrackerTrack(t.id)),
});

export const getTrackerProject = async (sheetId: string, options: RequestOptions = {}): Promise<TrackerProject> => {
    const artists = await getTrackerArtists(options);
    const artist = artists.find((a) => a.sheetId === sheetId);
    if (!artist) throw new NotFoundError(sheetId);
    const data = await getJson<RawTrackerData>(`${TRACKER_API_BASE}${encodeURIComponent(sheetId)}/`, options);
    return {
        artist,
        eras: (data.eras ?? [])
            .filter((era) => !isBlockedTrackerProject(sheetId, era.name))
            .map((era) => toEra(era, artist)),
        lastUpdated: data.last_updated ?? null,
    };
};

export const matchTrackerArtist = (artists: readonly TrackerArtist[], name: string): TrackerArtist | null => {
    if (!name) return null;
    const lower = name.toLowerCase();
    const exact = artists.find((artist) => artist.name.toLowerCase() === lower);
    if (exact) return exact;
    const needle = normalizeArtistName(name);
    if (!needle) return null;
    return (
        artists.find((artist) => {
            const candidate = normalizeArtistName(artist.name);
            return !!candidate && (candidate === needle || candidate.includes(needle) || needle.includes(candidate));
        }) ?? null
    );
};

interface TrackerTrackRef {
    sheetId: string;
    era: string;
    index: number;
}

export const parseTrackerTrackId = (id: string, sheetIds: readonly string[]): TrackerTrackRef | null => {
    const match = /^tracker-(.+)-(\d+)$/.exec(id);
    if (!match?.[1] || !match[2]) return null;
    const body = match[1];
    const sheetId = [...sheetIds]
        .sort((a, b) => b.length - a.length)
        .find((candidate) => body.startsWith(`${candidate}-`));
    if (!sheetId) return null;
    return { sheetId, era: body.slice(sheetId.length + 1), index: Number(match[2]) };
};

export interface TrackerTrackPage {
    project: TrackerProject;
    era: TrackerEra;
    track: Track;
}

export const getTrackerTrack = async (id: string, options: RequestOptions = {}): Promise<TrackerTrackPage> => {
    const artists = await getTrackerArtists(options);
    const ref = parseTrackerTrackId(
        id,
        artists.map((artist) => artist.sheetId)
    );
    if (!ref) throw new NotFoundError(id);
    const project = await getTrackerProject(ref.sheetId, options);
    const era = project.eras.find((item) => item.name === ref.era);
    const track = era?.tracks.find((item) => item.id === id);
    if (!era || !track) throw new NotFoundError(id);
    return { project, era, track };
};
