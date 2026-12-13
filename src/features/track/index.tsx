import { useParams } from 'wouter';
import { getTrack } from '@/engine/api/catalog';
import { shouldHideTrack } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import { LoadError, useQuery } from '@/features/shared';
import { PageSkeleton } from '@/ui';
import { DmcaNotice } from './DmcaNotice';
import { TrackerTrackPage } from './TrackerTrackPage';
import { TrackHero } from './TrackHero';
import { TrackSections } from './TrackSections';

function TrackView({ track }: { track: Track }) {
    if (shouldHideTrack(track)) return <DmcaNotice />;
    return (
        <>
            <title>{`${track.title} - ${track.artists.map((artist) => artist.name).join(', ')}`}</title>
            <TrackHero track={track} />
            <TrackSections track={track} />
        </>
    );
}

function CatalogTrackPage({ id }: { id: string }) {
    const { data, error, reload } = useQuery(`track:${id}`, (signal) => getTrack(id, { signal }));
    if (data) return <TrackView key={id} track={data} />;
    if (error) return <LoadError error={error} what="Track" onRetry={reload} />;
    return <PageSkeleton />;
}

export default function TrackPage() {
    const { id = '' } = useParams<{ id: string }>();
    return id.startsWith('tracker-') ? <TrackerTrackPage key={id} id={id} /> : <CatalogTrackPage id={id} />;
}
