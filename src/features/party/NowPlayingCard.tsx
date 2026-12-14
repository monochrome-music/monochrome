import { Pause } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Track } from '@/engine/types';
import { trackArtists } from '@/features/shared/paths';
import { formatList } from '@/i18n/format';
import { Cover, PlayingIndicator } from '@/ui';
import styles from './PartyHero.module.css';

interface NowPlayingCardProps {
    track: Track | null;
    isPlaying: boolean;
    isHost: boolean;
    cover: string | null;
}

export function NowPlayingCard({ track, isPlaying, isHost, cover }: NowPlayingCardProps) {
    const { t } = useTranslation();
    if (!track) {
        return (
            <div className={styles.np}>
                <div className={styles.emptyCover} />
                <div className={styles.npInfo}>
                    <div className={styles.npTitle}>{t('party.nowPlaying.nothing')}</div>
                    <div className={styles.npArtist}>
                        {isHost ? t('party.nowPlaying.hostHint') : t('party.nowPlaying.guestHint')}
                    </div>
                </div>
            </div>
        );
    }
    const artists = formatList(trackArtists(track).map((artist) => artist.name));
    return (
        <div className={styles.np}>
            <Cover src={cover} alt="" size="lg" className={styles.npCover} />
            <div className={styles.npInfo}>
                <div className={styles.npLabel}>
                    {isPlaying ? <PlayingIndicator /> : <Pause />}
                    {isPlaying ? t('party.nowPlaying.playing') : t('party.nowPlaying.paused')}
                </div>
                <div className={styles.npTitle}>{track.title}</div>
                <div className={styles.npArtist}>{artists}</div>
            </div>
        </div>
    );
}
