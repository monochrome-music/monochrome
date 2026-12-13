import type { Track } from '@/engine/types';
import { playTracksFrom, TrackCard, type PlaySource } from '@/features/shared';
import { usePlayer } from '@/stores/player';
import { MediaGrid } from '@/ui';

export function LikedTrackGrid({ tracks, source }: { tracks: readonly Track[]; source: PlaySource }) {
    const currentId = usePlayer((state) => state.track?.id ?? null);
    const playing = usePlayer((state) => state.status === 'playing' || state.status === 'loading');

    const play = (index: number) => {
        if (tracks[index]?.id === currentId) void usePlayer.getState().togglePlay();
        else void playTracksFrom(tracks, index, source);
    };

    return (
        <MediaGrid>
            {tracks.map((track, index) => (
                <TrackCard
                    key={track.id}
                    track={track}
                    playing={track.id === currentId && playing}
                    onPlay={() => play(index)}
                />
            ))}
        </MediaGrid>
    );
}
