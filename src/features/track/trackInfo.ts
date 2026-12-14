import { create } from 'zustand';
import { servedDetails, servedLabel } from '@/engine/api/probe';
import type { StreamProbe, Track } from '@/engine/types';
import { trackArtists } from '@/features/shared/paths';
import { i18n } from '@/i18n';
import { formatDate } from '@/i18n/format';
import type { MessageKey } from '@/i18n/keys';
import { formatTime } from '@/lib/format';

export type InfoRow = [label: string, value: string];

interface TrackInfo {
    rows: InfoRow[];
    notes: string;
    sourceUrl: string;
    ids: InfoRow[];
}

const unknown = () => i18n.t('common.state.unknown');

const date = (value: string | null | undefined) => (value ? formatDate(value, {}) : unknown());

const label = (key: string) => i18n.t(`catalog.trackInfo.fields.${key}` as MessageKey);

const present = (rows: [string, string | number | null | undefined | false][]): InfoRow[] =>
    rows.flatMap(([key, value]) => (value ? [[label(key), String(value)] as InfoRow] : []));

const artistNames = (track: Track) =>
    trackArtists(track)
        .map((artist) => artist.name)
        .join(', ');

const qualityRows = (track: Track, served: StreamProbe | null): InfoRow[] =>
    served
        ? [[label('quality'), servedLabel(served)], ...servedDetails(served)]
        : [
              [
                  label('quality'),
                  track.audioQuality === 'LOSSLESS' ? i18n.t('catalog.trackInfo.lossless') : track.audioQuality,
              ],
          ];

export const trackInfo = (track: Track, served: StreamProbe | null = null): TrackInfo => {
    const { source } = track;
    if (source.type === 'tracker') {
        const { tracker } = source;
        return {
            rows: present([
                ['artist', artistNames(track)],
                ['era', tracker.era],
                ['timeline', tracker.timeline],
                ['category', tracker.category],
                ['trackNumber', track.trackNumber],
                ['duration', formatTime(track.duration)],
                ['quality', tracker.quality],
                ['availableLength', tracker.availableLength],
            ]),
            notes: tracker.description,
            sourceUrl: tracker.sourceUrl,
            ids: present([['trackId', track.id]]),
        };
    }
    return {
        rows: [
            ...present([
                ['artist', artistNames(track)],
                ['album', track.album?.title || unknown()],
                ['releaseDate', date(track.album?.releaseDate)],
                ['duration', formatTime(track.duration)],
                ['trackNumber', track.trackNumber],
                ['discNumber', track.discNumber],
                ['version', track.version],
                ['explicit', track.explicit && i18n.t('catalog.trackInfo.yes')],
            ]),
            ...qualityRows(track, served),
            ...present([
                ['isrc', track.isrc],
                ['label', track.album?.label],
                ['copyright', track.album?.copyright],
            ]),
        ],
        notes: '',
        sourceUrl: '',
        ids: present([
            ['trackId', track.id],
            ['albumId', track.album?.id],
        ]),
    };
};

export const useTrackInfo = create<{ track: Track | null }>()(() => ({ track: null }));

export const openTrackInfo = (track: Track): void => useTrackInfo.setState({ track });

export const closeTrackInfo = (): void => useTrackInfo.setState({ track: null });
