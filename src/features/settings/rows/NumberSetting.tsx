import { useSettingState } from '@/stores/settings';
import { Input } from '@/ui';
import type { NumberSetting as NumberSettingName, RowFieldProps } from '../types';
import { SettingRow } from './SettingRow';
import styles from './Rows.module.css';

interface NumberSettingProps extends RowFieldProps {
    name: NumberSettingName;
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
}

export function NumberSetting({ name, label, description, min, max, step, unit, disabled }: NumberSettingProps) {
    const [value, setValue] = useSettingState(name);
    return (
        <SettingRow label={label} description={description} disabled={disabled}>
            <Input
                type="number"
                className={styles.number}
                wrapperClassName={styles.number}
                aria-label={label}
                value={value}
                min={min}
                max={max}
                step={step}
                disabled={disabled}
                onChange={(event) => {
                    const next = event.target.valueAsNumber;
                    if (Number.isFinite(next)) setValue(next);
                }}
            />
            {unit && <span className={styles.value}>{unit}</span>}
        </SettingRow>
    );
}
