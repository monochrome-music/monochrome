import type { Track } from '@/engine/types';
import { escapeHtml } from '@/lib/text';
import { getTrackArtists } from '@/lib/track';
import { sanitizeForFilename } from '@/lib/template';

export type CollectionKind = 'album' | 'playlist' | 'queue' | 'liked' | 'discography';

export interface CollectionInfo {
    id?: string | null;
    title: string;
    artist?: string | null;
    releaseDate?: string | null;
    cover?: string | null;
}

type TrackPaths = readonly (string | null)[];

const today = () => new Date().toISOString().split('T')[0];
const seconds = (track: Track) => Math.round(track.duration || 0);
const xml = (value: string | number | null | undefined) => escapeHtml(String(value ?? ''));

const header = (info: CollectionInfo) =>
    [
        ...(info.title ? [`#PLAYLIST:${sanitizeForFilename(info.title)}`] : []),
        ...(info.artist ? [`#ARTIST:${info.artist}`] : []),
        `#DATE:${today()}`,
        '',
    ].join('\n');

const entries = (tracks: readonly Track[], paths: TrackPaths, suffix: string) =>
    tracks
        .map((track, index) => {
            const path = paths[index];
            if (!path) return '';
            return `#EXTINF:${seconds(track)}${suffix},${getTrackArtists(track)} - ${track.title || 'Unknown Title'}\n${path}\n\n`;
        })
        .join('');

export const generateM3U = (info: CollectionInfo, tracks: readonly Track[], paths: TrackPaths): string =>
    `#EXTM3U\n${header(info)}\n${entries(tracks, paths, '')}`;

export const generateM3U8 = (info: CollectionInfo, tracks: readonly Track[], paths: TrackPaths): string => {
    const target = Math.max(0, ...tracks.map(seconds));
    const head = `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-TARGETDURATION:${target}\n`;
    return `${head}${header(info)}\n${entries(tracks, paths, '.000')}#EXT-X-ENDLIST\n`;
};

export const generateCUE = (info: CollectionInfo, tracks: readonly Track[], paths: TrackPaths): string => {
    const performer = info.artist || 'Unknown Artist';
    const lines = [`PERFORMER "${performer}"`, `TITLE "${info.title || 'Unknown Album'}"`];
    tracks.forEach((track, index) => {
        const path = paths[index];
        if (!path) return;
        lines.push(
            `FILE "${path}" ${(path.split('.').pop() ?? '').toUpperCase()}`,
            `  TRACK ${String(track.trackNumber || index + 1).padStart(2, '0')} AUDIO`,
            `    TITLE "${track.title || 'Unknown Track'}"`,
            `    PERFORMER "${track.artist.name || getTrackArtists(track) || performer}"`,
            '    INDEX 01 00:00:00'
        );
    });
    return `${lines.join('\n')}\n`;
};

const nfoTrack = (track: Track, index: number, album: boolean) =>
    [
        '  <track>',
        `    <position>${index + 1}</position>`,
        `    <title>${xml(track.title)}</title>`,
        `    <artist>${xml(getTrackArtists(track))}</artist>`,
        ...(album ? [] : [`    <album>${xml(track.album?.title)}</album>`]),
        `    <duration>${seconds(track)}</duration>`,
        ...(album && track.trackNumber ? [`    <track>${track.trackNumber}</track>`] : []),
        `    <musicbrainztrackid>${xml(track.id)}</musicbrainztrackid>`,
        '  </track>',
    ].join('\n');

export const generateNFO = (info: CollectionInfo, tracks: readonly Track[], kind: CollectionKind): string => {
    const album = kind === 'album';
    const tag = album ? 'album' : 'musicplaylist';
    const year = info.releaseDate ? new Date(info.releaseDate).getUTCFullYear() : null;
    const head = album
        ? [
              `  <title>${xml(info.title || 'Unknown Album')}</title>`,
              `  <artist>${xml(info.artist || 'Unknown Artist')}</artist>`,
              ...(year ? [`  <year>${year}</year>`] : []),
              `  <musicbrainzalbumid>${xml(info.id)}</musicbrainzalbumid>`,
          ]
        : [
              `  <title>${xml(info.title || 'Unknown Playlist')}</title>`,
              `  <artist>${xml(info.artist || 'Various Artists')}</artist>`,
          ];
    return [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        `<${tag}>`,
        ...head,
        `  <dateadded>${new Date().toISOString()}</dateadded>`,
        ...tracks.map((track, index) => nfoTrack(track, index, album)),
        `</${tag}>`,
        '',
    ].join('\n');
};

export const generateJSON = (
    info: CollectionInfo,
    tracks: readonly Track[],
    kind: CollectionKind,
    albumArtist: string | null = null
): string => {
    const playlist = {
        title: info.title || 'Unknown',
        artist: info.artist || 'Various Artists',
        id: info.id ?? null,
        ...(kind === 'album'
            ? { releaseDate: info.releaseDate ?? null, numberOfTracks: tracks.length, cover: info.cover ?? null }
            : {}),
    };
    return JSON.stringify(
        {
            format: 'monochrome-playlist',
            version: '1.0',
            type: kind,
            generated: new Date().toISOString(),
            playlist,
            tracks: tracks.map((track, index) => ({
                position: index + 1,
                id: track.id || null,
                title: track.title || 'Unknown Title',
                artist: getTrackArtists(track) || 'Unknown Artist',
                album: track.album?.title || null,
                albumArtist,
                trackNumber: track.trackNumber || null,
                duration: seconds(track),
                isrc: track.isrc || null,
                releaseDate: track.album?.releaseDate || null,
            })),
        },
        null,
        2
    );
};
