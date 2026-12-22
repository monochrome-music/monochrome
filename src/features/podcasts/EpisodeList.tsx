import { useTranslation } from 'react-i18next';
import type { Episode, Track } from '@/engine/types';
import { playTracksFrom, TrackMenu } from '@/features/shared';
import { formatTime } from '@/lib/format';
import { useCovers } from '@/stores/customCovers';
import { usePlayer } from '@/stores/player';
import { TrackList, TrackRow } from '@/ui';
import { episodeDate } from './podcastText';

interface EpisodeListProps {
    podcastId: string;
    episodes: readonly Episode[];
    tracks: readonly Track[];
}

export function EpisodeList({ podcastId, episodes, tracks }: EpisodeListProps) {
    const { t } = useTranslation();
    const covers = useCovers();
    const currentId = usePlayer((state) => state.track?.id ?? null);
    const playing = usePlayer((state) => state.status === 'playing' || state.status === 'loading');

    const play = (index: number) => {
        if (tracks[index]?.id === currentId) void usePlayer.getState().togglePlay();
        else void playTracksFrom(tracks, index, { key: `podcast:${podcastId}` });
    };

    return (
        <TrackList label={t('catalog.podcasts.episodes')}>
            {tracks.map((track, index) => {
                const active = track.id === currentId;
                return (
                    <TrackRow
                        key={track.id}
                        title={track.title}
                        cover={covers.track(track, 160)}
                        explicit={track.explicit}
                        artists={episodeDate(episodes[index]?.publishedAt ?? 0)}
                        duration={track.duration ? formatTime(track.duration) : ''}
                        active={active}
                        playing={active && playing}
                        onPlay={() => play(index)}
                        renderMenu={() => <TrackMenu track={track} />}
                    />
                );
            })}
        </TrackList>
    );
}
