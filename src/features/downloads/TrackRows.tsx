import type { JobTrack } from '@/engine/downloads';
import { ProgressBar } from '@/ui';
import styles from './Downloads.module.css';

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export function TrackRows({ tracks }: { tracks: readonly JobTrack[] }) {
    if (!tracks.length) return null;
    return (
        <ul className={styles.tracks}>
            {tracks.map((track) => (
                <li key={track.id} className={styles.track}>
                    <div className={styles.trackHead}>
                        <span className={styles.trackTitle}>{track.title}</span>
                        <span className={styles.trackPct}>
                            {track.phase === 'converting'
                                ? `Converting ${percent(track.fraction)}`
                                : percent(track.fraction)}
                        </span>
                    </div>
                    <ProgressBar value={track.fraction} label={`${track.title} progress`} className={styles.trackBar} />
                </li>
            ))}
        </ul>
    );
}
