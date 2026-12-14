import { useTranslation } from 'react-i18next';
import { getAlbum } from '@/engine/api/catalog';
import { recommendedTracks } from '@/engine/api/recommendations/recs';
import { filterTracks } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import { ConnectedTrackList, type QueryResult, SectionError, useQuery } from '@/features/shared';
import { Section, TrackListSkeleton } from '@/ui';

const SIMILAR_LIMIT = 10;

interface TrackSectionProps {
    title: string;
    query: QueryResult<Track[]>;
    sourceKey: string;
    showCover?: boolean;
}

function TrackSectionBody({ title, query, sourceKey, showCover }: TrackSectionProps) {
    if (query.data) {
        return (
            <ConnectedTrackList tracks={query.data} context={{ key: sourceKey }} showCover={showCover} label={title} />
        );
    }
    if (query.error) return <SectionError error={query.error} onRetry={query.reload} />;
    return <TrackListSkeleton count={5} />;
}

function TrackSection({ title, query, sourceKey, showCover = false }: TrackSectionProps) {
    if (query.data && !query.data.length) return null;
    return (
        <Section title={title}>
            <TrackSectionBody title={title} query={query} sourceKey={sourceKey} showCover={showCover} />
        </Section>
    );
}

export function TrackSections({ track }: { track: Track }) {
    const { t } = useTranslation();
    const albumId = track.album?.id ?? '';
    const album = useQuery(albumId ? `album:${albumId}` : null, (signal) => getAlbum(albumId, { signal }));
    const albumTracks = { ...album, data: album.data?.tracks };
    const similar = useQuery(`similar-tracks:${track.id}`, async () => {
        const exclude = new Set([track.id, ...(album.data?.tracks ?? []).map((item) => item.id)]);
        const tracks = await recommendedTracks([track], { limit: 12 });
        return filterTracks(tracks.filter((item) => !exclude.has(item.id))).slice(0, SIMILAR_LIMIT);
    });

    return (
        <>
            {albumId && (
                <TrackSection
                    title={t('catalog.track.moreFromAlbum')}
                    query={albumTracks}
                    sourceKey={`album:${albumId}`}
                />
            )}
            <TrackSection
                title={t('catalog.track.similar')}
                query={similar}
                sourceKey={`similar:${track.id}`}
                showCover
            />
        </>
    );
}
