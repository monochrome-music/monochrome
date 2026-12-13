import { X } from 'lucide-react';
import type { EqBand, EqChannel, FilterKind } from '@/engine/audio/biquad';
import { IconButton, Select, Slider } from '@/ui';
import { decibels } from '../format';
import { CommitInput } from './CommitInput';
import styles from './Eq.module.css';

const TYPES: { value: FilterKind; label: string }[] = [
    { value: 'peaking', label: 'Peak' },
    { value: 'lowshelf', label: 'Low Shelf' },
    { value: 'highshelf', label: 'High Shelf' },
];

const CHANNELS: { value: EqChannel; label: string }[] = [
    { value: 'stereo', label: 'Stereo' },
    { value: 'mid', label: 'Mid' },
    { value: 'side', label: 'Side' },
];

interface ParametricBandRowProps {
    band: EqBand;
    index: number;
    gainRange: { min: number; max: number };
    removable: boolean;
    onChange: (patch: Partial<EqBand>) => void;
    onGain: (gain: number) => void;
    onRemove: () => void;
}

export function ParametricBandRow({
    band,
    index,
    gainRange,
    removable,
    onChange,
    onGain,
    onRemove,
}: ParametricBandRowProps) {
    const name = `Band ${index + 1}`;
    return (
        <div className={styles.bandRow}>
            <span className={styles.bandIndex}>{index + 1}</span>
            <Select
                aria-label={`${name} type`}
                wrapperClassName={styles.bandType}
                options={TYPES}
                value={band.type}
                onValueChange={(type) => onChange({ type: type as FilterKind })}
            />
            <CommitInput
                hideLabel
                label={`${name} frequency (Hz)`}
                value={band.freq}
                min={10}
                max={96000}
                onCommit={(freq) => onChange({ freq })}
            />
            <Slider
                className={styles.bandGain}
                label={`${name} gain`}
                value={band.gain}
                min={gainRange.min}
                max={gainRange.max}
                step={0.1}
                formatValue={decibels}
                onChange={onGain}
            />
            <span className={styles.bandGainValue}>{decibels(band.gain)}</span>
            <CommitInput
                hideLabel
                label={`${name} Q`}
                value={Math.round(band.q * 100) / 100}
                min={0.1}
                max={20}
                step={0.1}
                onCommit={(q) => onChange({ q })}
            />
            <Select
                aria-label={`${name} channel`}
                wrapperClassName={styles.bandChannel}
                options={CHANNELS}
                value={band.channel}
                onValueChange={(channel) => onChange({ channel: channel as EqChannel })}
            />
            <IconButton label={`Remove ${name}`} icon={<X />} size="sm" disabled={!removable} onClick={onRemove} />
        </div>
    );
}
