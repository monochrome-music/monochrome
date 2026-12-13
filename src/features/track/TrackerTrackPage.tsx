import { isBlockedTrackerTrack } from '@/engine/api/content-filter';
import { getTrackerTrack, type TrackerTrackPage as TrackerTrackData } from '@/engine/api/unreleased';
import {
    CollectionActions,
    ConnectedTrackList,
    LoadError,
    playTracksFrom,
    unreleasedPath,
    useQuery,
} from '@/features/shared';
import type { PlayCollection } from '@/features/shared/usePlayCollection';
import { OtherEras } from '@/features/unreleased/EraCard';
import { availableTracks, eraSource } from '@/features/unreleased/tracker';
import { formatTime } from '@/lib/format';
import { usePlayer } from '@/stores/player';
import { PageHeader, PageSkeleton, TextLink } from '@/ui';
import { DmcaNotice } from './DmcaNotice';

function TrackerTrackView({ data: { project, era, track } }: { data: TrackerTrackData }) {
    const { sheetId } = project.artist;
    const queue = availableTracks(era.tracks);
    const source = eraSource(sheetId, era);
    const current = usePlayer((state) => state.track?.id === track.id);
    const playing = usePlayer((state) => current && (state.status === 'playing' || state.status === 'loading'));
    const play = () => playTracksFrom(queue, Math.max(0, queue.indexOf(track)), source);
    const playback: PlayCollection = {
        active: current,
        playing,
        play,
        toggle: () => void (current ? usePlayer.getState().togglePlay() : play()),
    };
    const cover = era.cover ?? project.artist.image;

    return (
        <>
            <title>{`${track.title} - ${project.artist.name}`}</title>
            <PageHeader
                title={track.title}
                type="Unreleased Song"
                cover={cover}
                backdrop={cover}
                meta={[
                    <>
                        By{' '}
                        <TextLink href={unreleasedPath(sheetId)} tone="default">
                            {project.artist.name}
                        </TextLink>
                    </>,
                    <>
                        From{' '}
                        <TextLink href={unreleasedPath(sheetId, era.name)} tone="default">
                            {era.name}
                        </TextLink>
                    </>,
                    era.timeline,
                    formatTime(track.duration),
                ]}
                actions={
                    <CollectionActions
                        playback={playback}
                        playLabel="Play Track"
                        shuffle={false}
                        disabled={track.unavailable}
                    />
                }
            />
            <ConnectedTrackList tracks={[track]} queue={queue} context={source} label={track.title} />
            <OtherEras sheetId={sheetId} project={project} current={era.name} />
        </>
    );
}

export function TrackerTrackPage({ id }: { id: string }) {
    const blocked = isBlockedTrackerTrack(id);
    const { data, error, reload } = useQuery(blocked ? null : `tracker:track:${id}`, (signal) =>
        getTrackerTrack(id, { signal })
    );
    if (blocked) return <DmcaNotice />;
    if (data) return <TrackerTrackView data={data} />;
    if (error) return <LoadError error={error} what="Track" onRetry={reload} />;
    return <PageSkeleton />;
}
