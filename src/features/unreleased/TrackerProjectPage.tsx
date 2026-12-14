import { Trans, useTranslation } from 'react-i18next';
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
    const { t } = useTranslation();
    const { data, error, reload } = useTrackerProject(sheetId);

    if (error && !data) return <LoadError error={error} what={t('catalog.unreleased.projectNoun')} onRetry={reload} />;
    if (!data) return <PageSkeleton />;

    const era = data.eras.find((item) => item.name === name);
    if (!era)
        return (
            <NotFound
                what={t('catalog.unreleased.projectNoun')}
                action={
                    <ButtonLink href={unreleasedPath(sheetId)}>
                        {t('catalog.unreleased.backTo', { name: data.artist.name })}
                    </ButtonLink>
                }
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
    const { t } = useTranslation();
    const source = eraSource(sheetId, era);
    const playable = availableTracks(era.tracks);
    const collection = usePlayCollection(source, () => playable);
    const cover = era.cover ?? project.artist.image;

    return (
        <>
            <PageHeader
                title={era.name}
                type={t('catalog.unreleased.project')}
                cover={cover}
                backdrop={cover}
                meta={[
                    <Trans
                        key="by"
                        i18nKey="catalog.unreleased.byArtist"
                        values={{ name: project.artist.name }}
                        components={{
                            link: <TextLink href={unreleasedPath(sheetId)} tone="default" children={null} />,
                        }}
                    />,
                    era.timeline,
                    t('common.entities.track', { count: era.tracks.length }),
                    t('catalog.unreleased.available', { count: playable.length }),
                ]}
                description={era.description || undefined}
                actions={
                    <CollectionActions
                        playback={collection}
                        playLabel={t('catalog.unreleased.playProject')}
                        disabled={!playable.length}
                        onDownload={() => void downloadTracks(playable)}
                        onAddToPlaylist={() => openAddToPlaylist(playable)}
                    />
                }
            />
            {era.tracks.length ? (
                <ConnectedTrackList
                    tracks={era.tracks}
                    context={source}
                    label={t('catalog.unreleased.projectTracks', { name: era.name })}
                />
            ) : (
                <EmptyState compact title={t('catalog.unreleased.noTracks')} />
            )}
            <OtherEras sheetId={sheetId} project={project} current={era.name} />
        </>
    );
}
