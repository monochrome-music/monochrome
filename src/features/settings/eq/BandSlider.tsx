import { frequencyLabel } from '@/engine/audio/eq-presets';
import { hertz, signedDecimal } from '../format';
import styles from './Eq.module.css';

interface BandSliderProps {
    frequency: number;
    gain: number;
    range: number;
    onChange: (gain: number) => void;
}

export function BandSlider({ frequency, gain, range, onChange }: BandSliderProps) {
    const label = frequencyLabel(frequency);
    return (
        <label className={styles.band}>
            <span className={styles.bandValue}>{signedDecimal(gain)}</span>
            <input
                type="range"
                className={styles.bandInput}
                aria-label={hertz(label)}
                min={-range}
                max={range}
                step={0.1}
                value={gain}
                onChange={(event) => onChange(event.target.valueAsNumber)}
                onDoubleClick={() => onChange(0)}
            />
            <span className={styles.bandLabel}>{label}</span>
        </label>
    );
}
