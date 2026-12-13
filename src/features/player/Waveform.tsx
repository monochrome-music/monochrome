import type { CSSProperties } from 'react';
import styles from './Waveform.module.css';

export function Waveform({ mask }: { mask: string }) {
    const style = { '--waveform': `url("${mask}")` } as CSSProperties;
    return (
        <div className={styles.waveform} style={style} aria-hidden="true">
            <div className={styles.base} />
            <div className={styles.played} />
        </div>
    );
}
