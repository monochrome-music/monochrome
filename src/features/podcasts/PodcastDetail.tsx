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
    const podcast = useQuery(`podcast:${id}`, (signal) => getPodcast(id, { signal }));
    const info = podcast.data;

    if (podcast.error && !info) return <LoadError error={podcast.error} what="Podcast" onRetry={podcast.reload} />;
    if (info === undefined) return <PageSkeleton />;
    if (info === null) return <NotFound what="Podcast" />;
    return <PodcastView id={id} info={info} />;
}

interface EpisodesBodyProps {
    id: string;
    episodes: QueryResult<Page<Episode>>;
    tracks: readonly Track[];
}

function EpisodesBody({ id, episodes, tracks }: EpisodesBodyProps) {
    if (episodes.error && !episodes.data) {
        return <SectionError error={episodes.error} title="Failed to load episodes" onRetry={episodes.reload} />;
    }
    if (!episodes.data) return <TrackListSkeleton />;
    if (!tracks.length) return <EmptyState compact title="No episodes yet." />;
    return <EpisodeList podcastId={id} episodes={episodes.data.items} tracks={tracks} />;
}

function PodcastView({ id, info }: { id: string; info: Podcast }) {
    const episodes = useQuery(`podcast:${id}:episodes`, (signal) => getEpisodes(id, { max: 10000, signal }));
    const tracks = (episodes.data?.items ?? []).map((episode) => episodeToTrack(episode, info));
    const playback = usePlayCollection({ key: `podcast:${id}` }, () => tracks);
    const description = plainText(info.description);

    return (
        <>
            <PageHeader
                title={info.title}
                type="Podcast"
                cover={info.image}
                backdrop={info.image}
                meta={[`${info.episodeCount} episodes`, info.author]}
                description={description ? <span className={styles.description}>{description}</span> : undefined}
                actions={
                    <CollectionActions
                        playback={playback}
                        playLabel="Play Latest"
                        shuffle={false}
                        disabled={!tracks.length}
                    />
                }
            />
            <Section title="Episodes">
                <EpisodesBody id={id} episodes={episodes} tracks={tracks} />
            </Section>
        </>
    );
}
