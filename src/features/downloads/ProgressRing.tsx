import type { ReactNode } from 'react';
import styles from './Downloads.module.css';

const RADIUS = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ProgressRing({ value, children }: { value: number | null; children: ReactNode }) {
    return (
        <span className={styles.ring} data-indeterminate={value === 0 || undefined}>
            {value !== null && (
                <svg className={styles.ringSvg} viewBox="0 0 36 36" aria-hidden="true">
                    <circle className={styles.ringTrack} cx="18" cy="18" r={RADIUS} />
                    <circle
                        className={styles.ringValue}
                        cx="18"
                        cy="18"
                        r={RADIUS}
                        strokeDasharray={CIRCUMFERENCE}
                        strokeDashoffset={CIRCUMFERENCE * (1 - Math.max(value, 0.04))}
                    />
                </svg>
            )}
            {children}
        </span>
    );
}
