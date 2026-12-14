import { useTranslation } from 'react-i18next';
import type { Track } from '@/engine/types';
import { coverSrc, playTracksFrom, type PlaySource } from '@/features/shared';
import { formatTime } from '@/lib/format';
import { getTrackArtists } from '@/lib/track';
import { usePlayer } from '@/stores/player';
import { TrackList, TrackRow } from '@/ui';

interface LocalTrackListProps {
    tracks: readonly Track[];
    source: PlaySource;
}

export function LocalTrackList({ tracks, source }: LocalTrackListProps) {
    const { t } = useTranslation();
    const currentId = usePlayer((state) => state.track?.id ?? null);
    const playing = usePlayer((state) => state.status === 'playing' || state.status === 'loading');

    const play = (track: Track, index: number) => {
        if (track.id === currentId) void usePlayer.getState().togglePlay();
        else void playTracksFrom(tracks, index, source);
    };

    return (
        <TrackList showAlbum label={t('library.local.listLabel')}>
            {tracks.map((track, index) => (
                <TrackRow
                    key={track.id}
                    title={track.title}
                    index={index + 1}
                    cover={track.album?.cover ? coverSrc(track.album.cover) : undefined}
                    artists={getTrackArtists(track)}
                    album={track.album?.title}
                    duration={track.duration ? formatTime(track.duration) : ''}
                    active={track.id === currentId}
                    playing={track.id === currentId && playing}
                    onPlay={() => play(track, index)}
                />
            ))}
        </TrackList>
    );
}
