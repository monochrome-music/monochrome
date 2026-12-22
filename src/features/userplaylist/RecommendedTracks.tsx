import { Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { recommendedTracks } from '@/engine/api/discover';
import type { Track, UserPlaylist } from '@/engine/types';
import { playTracksFrom, TrackArtistLinks, TrackMenu, useQuery, type QueryResult } from '@/features/shared';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { formatTime } from '@/lib/format';
import { useLibrary } from '@/stores/library';
import { usePlayer } from '@/stores/player';
import { IconButton, Section, toast, TrackList, TrackRow, TrackRowSkeleton } from '@/ui';
import styles from './UserPlaylist.module.css';
import { useCovers } from '@/stores/customCovers';

const addTrack = async (playlist: UserPlaylist, track: Track) => {
    try {
        await useLibrary.getState().addTracksToPlaylist(playlist.id, [track]);
        toast.success(i18n.t('library.userPlaylist.recommended.added', { name: playlist.name }));
    } catch (error) {
        toast.error(i18n.t('library.userPlaylist.recommended.addFailed'), { description: errorMessage(error) });
    }
};

interface RecommendationListProps {
    playlist: UserPlaylist;
    query: QueryResult<Track[]>;
    tracks: Track[];
}

function RecommendationList({ playlist, query, tracks }: RecommendationListProps) {
    const covers = useCovers();
    const { t } = useTranslation();
    const currentId = usePlayer((state) => state.track?.id ?? null);
    const playing = usePlayer((state) => state.status === 'playing' || state.status === 'loading');
    const source = { key: `playlist-recs:${playlist.id}` };

    if (query.loading && !tracks.length)
        return Array.from({ length: 5 }, (_, index) => <TrackRowSkeleton key={index} />);
    if (query.error) return <p className={styles.note}>{t('library.userPlaylist.recommended.loadFailed')}</p>;
    if (!tracks.length) return <p className={styles.note}>{t('library.userPlaylist.recommended.none')}</p>;
    return (
        <TrackList label={t('library.userPlaylist.recommended.title')}>
            {tracks.map((track, index) => (
                <TrackRow
                    key={track.id}
                    title={track.title}
                    cover={covers.track(track, 160)}
                    explicit={track.explicit}
                    artists={<TrackArtistLinks track={track} />}
                    duration={track.duration ? formatTime(track.duration) : ''}
                    active={track.id === currentId}
                    playing={track.id === currentId && playing}
                    onPlay={() => void playTracksFrom(tracks, index, source)}
                    actions={
                        <IconButton
                            label={t('library.userPlaylist.recommended.addTrack', {
                                title: track.title,
                                name: playlist.name,
                            })}
                            icon={<Plus />}
                            variant="ghost"
                            size="sm"
                            onClick={() => void addTrack(playlist, track)}
                        />
                    }
                    renderMenu={() => <TrackMenu track={track} />}
                />
            ))}
        </TrackList>
    );
}

export function RecommendedTracks({ playlist }: { playlist: UserPlaylist }) {
    const { t } = useTranslation();
    const [round, setRound] = useState(0);
    const seeds = playlist.tracks;
    const query = useQuery(seeds.length ? `playlist-recs:${playlist.id}:${round}` : null, () =>
        recommendedTracks(seeds, { limit: 20, skipCache: round > 0 })
    );
    if (!seeds.length) return null;

    const inPlaylist = new Set(seeds.map((track) => track.id));
    const tracks = (query.data ?? []).filter((track) => !inPlaylist.has(track.id));
    return (
        <Section
            title={t('library.userPlaylist.recommended.title')}
            className={styles.recommended}
            actions={
                <IconButton
                    label={t('library.userPlaylist.recommended.refresh')}
                    icon={<RefreshCw />}
                    variant="ghost"
                    disabled={query.loading}
                    onClick={() => setRound((count) => count + 1)}
                />
            }
        >
            <RecommendationList playlist={playlist} query={query} tracks={tracks} />
        </Section>
    );
}
