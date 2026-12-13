import { Slider } from '@/ui';
import { decibels } from '../format';
import styles from './Eq.module.css';

export function PreampSlider({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
    return (
        <div className={styles.preamp}>
            <span className={styles.preampLabel}>Preamp</span>
            <Slider
                className={styles.grow}
                label="Preamp"
                value={value}
                min={-20}
                max={20}
                step={0.1}
                formatValue={decibels}
                onCommit={onCommit}
            />
            <span className={styles.preampValue}>{decibels(value)}</span>
        </div>
    );
}
