import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { resetSettingValue, useSettingState } from '@/stores/settings';
import { IconButton, Slider } from '@/ui';
import type { NumberSetting, RowFieldProps } from '../types';
import { SettingRow } from './SettingRow';
import styles from './Rows.module.css';

interface SliderSettingProps extends RowFieldProps {
    name: NumberSetting;
    min: number;
    max: number;
    step: number;
    format: (value: number) => string;
    resettable?: boolean;
}

export function SliderSetting({
    name,
    label,
    description,
    min,
    max,
    step,
    format,
    resettable,
    disabled,
}: SliderSettingProps) {
    const { t } = useTranslation();
    const [value, setValue] = useSettingState(name);
    const [draft, setDraft] = useState<number | null>(null);
    const shown = draft ?? value;
    return (
        <SettingRow label={label} description={description} disabled={disabled} wide>
            <Slider
                className={styles.slider}
                label={label}
                value={shown}
                min={min}
                max={max}
                step={step}
                disabled={disabled}
                formatValue={format}
                onChange={setDraft}
                onCommit={(next) => {
                    setDraft(null);
                    setValue(next);
                }}
            />
            <span className={styles.value}>{format(shown)}</span>
            {resettable && (
                <IconButton
                    label={t('settings.resetValue', { label })}
                    icon={<RotateCcw />}
                    size="sm"
                    disabled={disabled}
                    onClick={() => resetSettingValue(name)}
                />
            )}
        </SettingRow>
    );
}
