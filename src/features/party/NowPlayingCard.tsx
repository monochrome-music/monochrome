import { Pause } from 'lucide-react';
import type { Track } from '@/engine/types';
import { trackArtists } from '@/features/shared/paths';
import { Cover, PlayingIndicator } from '@/ui';
import styles from './PartyHero.module.css';

interface NowPlayingCardProps {
    track: Track | null;
    isPlaying: boolean;
    isHost: boolean;
    cover: string | null;
}

export function NowPlayingCard({ track, isPlaying, isHost, cover }: NowPlayingCardProps) {
    if (!track) {
        return (
            <div className={styles.np}>
                <div className={styles.emptyCover} />
                <div className={styles.npInfo}>
                    <div className={styles.npTitle}>Nothing playing</div>
                    <div className={styles.npArtist}>
                        {isHost ? 'Play something to start the party' : 'Waiting for the host to play something'}
                    </div>
                </div>
            </div>
        );
    }
    const artists = trackArtists(track)
        .map((artist) => artist.name)
        .join(', ');
    return (
        <div className={styles.np}>
            <Cover src={cover} alt="" size="lg" className={styles.npCover} />
            <div className={styles.npInfo}>
                <div className={styles.npLabel}>
                    {isPlaying ? <PlayingIndicator /> : <Pause />}
                    {isPlaying ? 'Now playing' : 'Paused'}
                </div>
                <div className={styles.npTitle}>{track.title}</div>
                <div className={styles.npArtist}>{artists}</div>
            </div>
        </div>
    );
}
