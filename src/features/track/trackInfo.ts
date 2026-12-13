import { create } from 'zustand';
import { servedDetails, servedLabel } from '@/engine/api/probe';
import type { StreamProbe, Track } from '@/engine/types';
import { trackArtists } from '@/features/shared/paths';
import { formatTime } from '@/lib/format';

export type InfoRow = [label: string, value: string];

interface TrackInfo {
    rows: InfoRow[];
    notes: string;
    sourceUrl: string;
    ids: InfoRow[];
}

const date = (value: string | null | undefined) => (value ? new Date(value).toLocaleDateString() : 'Unknown');

const present = (rows: [string, string | number | null | undefined | false][]): InfoRow[] =>
    rows.flatMap(([label, value]) => (value ? [[label, String(value)] as InfoRow] : []));

const artistNames = (track: Track) =>
    trackArtists(track)
        .map((artist) => artist.name)
        .join(', ');

const qualityRows = (track: Track, served: StreamProbe | null): InfoRow[] =>
    served
        ? [['Quality', servedLabel(served)], ...servedDetails(served)]
        : [['Quality', track.audioQuality === 'LOSSLESS' ? 'Lossless' : track.audioQuality]];

export const trackInfo = (track: Track, served: StreamProbe | null = null): TrackInfo => {
    const { source } = track;
    if (source.type === 'tracker') {
        const { tracker } = source;
        return {
            rows: present([
                ['Artist', artistNames(track)],
                ['Era', tracker.era],
                ['Timeline', tracker.timeline],
                ['Category', tracker.category],
                ['Track Number', track.trackNumber],
                ['Duration', formatTime(track.duration)],
                ['Quality', tracker.quality],
                ['Available Length', tracker.availableLength],
            ]),
            notes: tracker.description,
            sourceUrl: tracker.sourceUrl,
            ids: present([['Track ID', track.id]]),
        };
    }
    return {
        rows: [
            ...present([
                ['Artist', artistNames(track)],
                ['Album', track.album?.title || 'Unknown'],
                ['Release Date', date(track.album?.releaseDate)],
                ['Duration', formatTime(track.duration)],
                ['Track Number', track.trackNumber],
                ['Disc Number', track.discNumber],
                ['Version', track.version],
                ['Explicit', track.explicit && 'Yes'],
            ]),
            ...qualityRows(track, served),
            ...present([
                ['ISRC', track.isrc],
                ['Label', track.album?.label],
                ['Copyright', track.album?.copyright],
            ]),
        ],
        notes: '',
        sourceUrl: '',
        ids: present([
            ['Track ID', track.id],
            ['Album ID', track.album?.id],
        ]),
    };
};

export const useTrackInfo = create<{ track: Track | null }>()(() => ({ track: null }));

export const openTrackInfo = (track: Track): void => useTrackInfo.setState({ track });

export const closeTrackInfo = (): void => useTrackInfo.setState({ track: null });
