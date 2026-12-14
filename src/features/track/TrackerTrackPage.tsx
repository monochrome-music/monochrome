import { Trans, useTranslation } from 'react-i18next';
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
    const { t } = useTranslation();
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
            <title>{t('catalog.track.documentTitle', { title: track.title, artist: project.artist.name })}</title>
            <PageHeader
                title={track.title}
                type={t('catalog.unreleased.song')}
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
                    <Trans
                        key="from"
                        i18nKey="catalog.unreleased.fromProject"
                        values={{ name: era.name }}
                        components={{
                            link: <TextLink href={unreleasedPath(sheetId, era.name)} tone="default" children={null} />,
                        }}
                    />,
                    era.timeline,
                    formatTime(track.duration),
                ]}
                actions={
                    <CollectionActions
                        playback={playback}
                        playLabel={t('catalog.track.playTrack')}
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
    const { t } = useTranslation();
    const blocked = isBlockedTrackerTrack(id);
    const { data, error, reload } = useQuery(blocked ? null : `tracker:track:${id}`, (signal) =>
        getTrackerTrack(id, { signal })
    );
    if (blocked) return <DmcaNotice />;
    if (data) return <TrackerTrackView data={data} />;
    if (error) return <LoadError error={error} what={t('common.nouns.track')} onRetry={reload} />;
    return <PageSkeleton />;
}
