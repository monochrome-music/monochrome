import type { Track, UserPlaylist } from '@/engine/types';
import { getTrackArtists } from '@/lib/track';

interface ExportTrack extends Track {
    addedAt?: number | string | null;
}

type ExportPlaylist = Pick<UserPlaylist, 'id' | 'name'> &
    Partial<Pick<UserPlaylist, 'description' | 'cover' | 'isPublic' | 'createdAt' | 'updatedAt'>>;

const CSV_HEADERS = [
    'Position',
    'Track Name',
    'Artist Name(s)',
    'Album',
    'Album Artist',
    'Track Number',
    'Duration (seconds)',
    'Duration',
    'ISRC',
    'Release Date',
    'Explicit',
    'Copyright',
    'Track ID',
    'Album ID',
    'Version',
    'Added At',
];

const csvEscape = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

const mmss = (seconds: number) => {
    const total = Math.round(seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

const isoDate = (value: number | string | null | undefined): string | null => {
    if (value === null || value === undefined || value === '') return null;
    return typeof value === 'number' ? new Date(value).toISOString() : value;
};

const copyright = (track: Track) => track.copyrights[0]?.text || track.album?.copyright || '';

export const generateFullCSV = (tracks: readonly ExportTrack[]): string => {
    const rows = tracks.map((track, index) => [
        String(index + 1),
        track.title || '',
        getTrackArtists(track),
        track.album?.title || '',
        '',
        String(track.trackNumber || ''),
        String(Math.round(track.duration || 0)),
        mmss(track.duration || 0),
        track.isrc || '',
        track.album?.releaseDate || '',
        track.explicit ? 'true' : 'false',
        copyright(track),
        track.id,
        track.album?.id || '',
        track.version || '',
        isoDate(track.addedAt) ?? '',
    ]);
    return `${[CSV_HEADERS, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n')}\n`;
};

export const generateFullJSON = (playlist: ExportPlaylist, tracks: readonly ExportTrack[]): string =>
    JSON.stringify(
        {
            format: 'monochrome-playlist-full',
            version: '1.0',
            type: 'playlist',
            generated: new Date().toISOString(),
            playlist: {
                id: playlist.id || null,
                name: playlist.name || null,
                description: playlist.description || null,
                cover: playlist.cover || null,
                isPublic: !!playlist.isPublic,
                createdAt: isoDate(playlist.createdAt),
                updatedAt: isoDate(playlist.updatedAt),
                numberOfTracks: tracks.length,
            },
            tracks: tracks.map((track, index) => ({
                position: index + 1,
                id: track.id || null,
                title: track.title || null,
                artist: getTrackArtists(track),
                artists: track.artists.map((artist) => ({ id: artist.id || null, name: artist.name || null })),
                album: track.album
                    ? {
                          id: track.album.id || null,
                          title: track.album.title || null,
                          artist: null,
                          releaseDate: track.album.releaseDate || null,
                          cover: track.album.cover || null,
                          numberOfTracks: null,
                      }
                    : null,
                trackNumber: track.trackNumber || null,
                duration: Math.round(track.duration || 0),
                isrc: track.isrc || null,
                explicit: track.explicit,
                copyright: copyright(track) || null,
                version: track.version || null,
                streamStartDate: null,
                addedAt: isoDate(track.addedAt),
            })),
        },
        null,
        2
    );
