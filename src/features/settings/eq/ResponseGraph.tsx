import type { FrequencyPoint } from '@/engine/audio/biquad';
import styles from './Eq.module.css';

const WIDTH = 600;
const HEIGHT = 200;
const MIN_FREQ = 20;
const MAX_FREQ = 20000;

const x = (freq: number) => (Math.log10(freq / MIN_FREQ) / Math.log10(MAX_FREQ / MIN_FREQ)) * WIDTH;

const path = (points: readonly FrequencyPoint[], min: number, max: number) =>
    points
        .filter((p) => p.freq >= MIN_FREQ && p.freq <= MAX_FREQ)
        .map(
            (p, i) => `${i ? 'L' : 'M'}${x(p.freq).toFixed(1)},${(((max - p.gain) / (max - min)) * HEIGHT).toFixed(1)}`
        )
        .join('');

interface ResponseGraphProps {
    measurement: readonly FrequencyPoint[];
    target: readonly FrequencyPoint[];
    corrected: readonly FrequencyPoint[];
    limits?: readonly number[];
}

export function ResponseGraph({ measurement, target, corrected, limits = [] }: ResponseGraphProps) {
    const gains = [...measurement, ...target, ...corrected].map((p) => p.gain);
    const min = Math.floor(Math.min(...gains) - 3);
    const max = Math.ceil(Math.max(...gains) + 3);
    return (
        <figure className={styles.graph}>
            <svg
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                preserveAspectRatio="none"
                role="img"
                aria-label="Frequency response"
            >
                {[100, 1000, 10000].map((freq) => (
                    <line key={freq} className={styles.gridLine} x1={x(freq)} x2={x(freq)} y1={0} y2={HEIGHT} />
                ))}
                {limits.map((freq) => (
                    <line
                        key={`limit-${freq}`}
                        className={styles.limitLine}
                        x1={x(freq)}
                        x2={x(freq)}
                        y1={0}
                        y2={HEIGHT}
                    />
                ))}
                <path className={styles.curveOriginal} d={path(measurement, min, max)} />
                <path className={styles.curveTarget} d={path(target, min, max)} />
                <path className={styles.curveCorrected} d={path(corrected, min, max)} />
            </svg>
            <figcaption className={styles.legend}>
                <span className={styles.legendOriginal}>Original</span>
                <span className={styles.legendTarget}>Target</span>
                <span className={styles.legendCorrected}>Corrected</span>
            </figcaption>
        </figure>
    );
}
