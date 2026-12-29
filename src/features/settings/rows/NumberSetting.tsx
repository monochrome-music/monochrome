import { useSettingState } from '@/stores/settings';
import type { NumberSetting as NumberSettingName, RowFieldProps } from '../types';
import { NumberInput } from './NumberInput';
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
            <NumberInput
                className={styles.number}
                wrapperClassName={styles.number}
                aria-label={label}
                value={value}
                min={min}
                max={max}
                step={step}
                disabled={disabled}
                onValue={setValue}
            />
            {unit && <span className={styles.value}>{unit}</span>}
        </SettingRow>
    );
}
