import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { EqBand, EqChannel, FilterKind } from '@/engine/audio/biquad';
import type { MessageKey } from '@/i18n/keys';
import { IconButton, Select, Slider } from '@/ui';
import { decibels } from '../format';
import { CommitInput } from './CommitInput';
import styles from './Eq.module.css';

const TYPES: { value: FilterKind; label: MessageKey }[] = [
    { value: 'peaking', label: 'settings.eq.parametric.types.peaking' },
    { value: 'lowshelf', label: 'settings.eq.parametric.types.lowShelf' },
    { value: 'highshelf', label: 'settings.eq.parametric.types.highShelf' },
];

const CHANNELS: { value: EqChannel; label: MessageKey }[] = [
    { value: 'stereo', label: 'settings.eq.parametric.channels.stereo' },
    { value: 'mid', label: 'settings.eq.parametric.channels.mid' },
    { value: 'side', label: 'settings.eq.parametric.channels.side' },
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
    const { t } = useTranslation();
    const bandValues = { band: index + 1 };
    const translate = (options: typeof TYPES | typeof CHANNELS) =>
        options.map((option) => ({ value: option.value, label: t(option.label) }));
    return (
        <div className={styles.bandRow}>
            <span className={styles.bandIndex}>{index + 1}</span>
            <Select
                aria-label={t('settings.eq.parametric.bandType', bandValues)}
                wrapperClassName={styles.bandType}
                options={translate(TYPES)}
                value={band.type}
                onValueChange={(type) => onChange({ type: type as FilterKind })}
            />
            <CommitInput
                hideLabel
                label={t('settings.eq.parametric.bandFrequency', bandValues)}
                value={band.freq}
                min={10}
                max={96000}
                onCommit={(freq) => onChange({ freq })}
            />
            <Slider
                className={styles.bandGain}
                label={t('settings.eq.parametric.bandGain', bandValues)}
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
                label={t('settings.eq.parametric.bandQ', bandValues)}
                value={Math.round(band.q * 100) / 100}
                min={0.1}
                max={20}
                step={0.1}
                onCommit={(q) => onChange({ q })}
            />
            <Select
                aria-label={t('settings.eq.parametric.bandChannel', bandValues)}
                wrapperClassName={styles.bandChannel}
                options={translate(CHANNELS)}
                value={band.channel}
                onValueChange={(channel) => onChange({ channel: channel as EqChannel })}
            />
            <IconButton
                label={t('settings.eq.parametric.removeBand', bandValues)}
                icon={<X />}
                size="sm"
                disabled={!removable}
                onClick={onRemove}
            />
        </div>
    );
}
