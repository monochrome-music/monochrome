import type { Track } from '@/engine/types';
import { formatTemplate } from '@/lib/template';
import { getTrackDiscNumber, getTrackTitle } from '@/lib/track';

export const buildTrackFilename = (
    template: string,
    track: Track,
    extension: string,
    sequenceNumber: number | null = null
): string =>
    `${formatTemplate(template, {
        discNumber: getTrackDiscNumber(track) ?? 1,
        trackNumber: sequenceNumber ?? track.trackNumber,
        artist: track.artist.name || track.artists[0]?.name || 'Unknown Artist',
        title: getTrackTitle(track),
        album: track.album?.title ?? null,
    })}.${extension}`;

export const releaseYear = (date: string | null | undefined): number | null => {
    const parsed = date ? new Date(date) : null;
    return parsed && !Number.isNaN(parsed.getTime()) ? parsed.getUTCFullYear() : null;
};

export const discFolder = (discNumber: number): string => `Disc ${discNumber}`;

export const withExtension = (path: string, extension: string): string => path.replace(/\.[^./]+$/, `.${extension}`);
