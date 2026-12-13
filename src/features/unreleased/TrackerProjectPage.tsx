import type { TrackerEra, TrackerProject } from '@/engine/tracker-types';
import {
    CollectionActions,
    ConnectedTrackList,
    downloadTracks,
    LoadError,
    NotFound,
    openAddToPlaylist,
    unreleasedPath,
    usePlayCollection,
} from '@/features/shared';
import { ButtonLink, EmptyState, PageHeader, PageSkeleton, TextLink } from '@/ui';
import { OtherEras } from './EraCard';
import { availableTracks, eraSource, useTrackerProject } from './tracker';

export function TrackerProjectPage({ sheetId, name }: { sheetId: string; name: string }) {
    const { data, error, reload } = useTrackerProject(sheetId);

    if (error && !data) return <LoadError error={error} what="Project" onRetry={reload} />;
    if (!data) return <PageSkeleton />;

    const era = data.eras.find((item) => item.name === name);
    if (!era)
        return (
            <NotFound
                what="Project"
                action={<ButtonLink href={unreleasedPath(sheetId)}>Back to {data.artist.name}</ButtonLink>}
            />
        );
    return <ProjectView sheetId={sheetId} project={data} era={era} />;
}

interface ProjectViewProps {
    sheetId: string;
    project: TrackerProject;
    era: TrackerEra;
}

function ProjectView({ sheetId, project, era }: ProjectViewProps) {
    const source = eraSource(sheetId, era);
    const playable = availableTracks(era.tracks);
    const collection = usePlayCollection(source, () => playable);
    const cover = era.cover ?? project.artist.image;

    return (
        <>
            <PageHeader
                title={era.name}
                type="Unreleased Project"
                cover={cover}
                backdrop={cover}
                meta={[
                    <>
                        By{' '}
                        <TextLink href={unreleasedPath(sheetId)} tone="default">
                            {project.artist.name}
                        </TextLink>
                    </>,
                    era.timeline,
                    `${era.tracks.length} track${era.tracks.length === 1 ? '' : 's'}`,
                    `${playable.length} available`,
                ]}
                description={era.description || undefined}
                actions={
                    <CollectionActions
                        playback={collection}
                        playLabel="Play Project"
                        disabled={!playable.length}
                        onDownload={() => void downloadTracks(playable)}
                        onAddToPlaylist={() => openAddToPlaylist(playable)}
                    />
                }
            />
            {era.tracks.length ? (
                <ConnectedTrackList tracks={era.tracks} context={source} label={`${era.name} tracks`} />
            ) : (
                <EmptyState compact title="No tracks in this project." />
            )}
            <OtherEras sheetId={sheetId} project={project} current={era.name} />
        </>
    );
}
