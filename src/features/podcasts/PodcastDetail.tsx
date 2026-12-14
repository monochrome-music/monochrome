import { useTranslation } from 'react-i18next';
import { episodeToTrack, getEpisodes, getPodcast } from '@/engine/api/podcasts';
import type { Episode, Page, Podcast, Track } from '@/engine/types';
import {
    CollectionActions,
    LoadError,
    NotFound,
    SectionError,
    usePlayCollection,
    useQuery,
    type QueryResult,
} from '@/features/shared';
import { EmptyState, PageHeader, PageSkeleton, Section, TrackListSkeleton } from '@/ui';
import { EpisodeList } from './EpisodeList';
import { plainText } from './podcastText';
import styles from './Podcasts.module.css';

export function PodcastDetail({ id }: { id: string }) {
    const { t } = useTranslation();
    const podcast = useQuery(`podcast:${id}`, (signal) => getPodcast(id, { signal }));
    const info = podcast.data;

    if (podcast.error && !info)
        return <LoadError error={podcast.error} what={t('common.nouns.podcast')} onRetry={podcast.reload} />;
    if (info === undefined) return <PageSkeleton />;
    if (info === null) return <NotFound what={t('common.nouns.podcast')} />;
    return <PodcastView id={id} info={info} />;
}

interface EpisodesBodyProps {
    id: string;
    episodes: QueryResult<Page<Episode>>;
    tracks: readonly Track[];
}

function EpisodesBody({ id, episodes, tracks }: EpisodesBodyProps) {
    const { t } = useTranslation();
    if (episodes.error && !episodes.data) {
        return (
            <SectionError
                error={episodes.error}
                title={t('catalog.podcasts.episodesFailed')}
                onRetry={episodes.reload}
            />
        );
    }
    if (!episodes.data) return <TrackListSkeleton />;
    if (!tracks.length) return <EmptyState compact title={t('catalog.podcasts.noEpisodes')} />;
    return <EpisodeList podcastId={id} episodes={episodes.data.items} tracks={tracks} />;
}

function PodcastView({ id, info }: { id: string; info: Podcast }) {
    const { t } = useTranslation();
    const episodes = useQuery(`podcast:${id}:episodes`, (signal) => getEpisodes(id, { max: 10000, signal }));
    const tracks = (episodes.data?.items ?? []).map((episode) => episodeToTrack(episode, info));
    const playback = usePlayCollection({ key: `podcast:${id}` }, () => tracks);
    const description = plainText(info.description);

    return (
        <>
            <PageHeader
                title={info.title}
                type={t('common.nouns.podcast')}
                cover={info.image}
                backdrop={info.image}
                meta={[t('catalog.podcasts.episodeCount', { count: info.episodeCount }), info.author]}
                description={description ? <span className={styles.description}>{description}</span> : undefined}
                actions={
                    <CollectionActions
                        playback={playback}
                        playLabel={t('catalog.podcasts.playLatest')}
                        shuffle={false}
                        disabled={!tracks.length}
                    />
                }
            />
            <Section title={t('catalog.podcasts.episodes')}>
                <EpisodesBody id={id} episodes={episodes} tracks={tracks} />
            </Section>
        </>
    );
}
