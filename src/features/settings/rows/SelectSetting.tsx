import type { Settings } from '@/engine/storage/settings-schema';
import { useSettingState } from '@/stores/settings';
import { Select, type SelectOption } from '@/ui';
import type { RowFieldProps, StringSetting } from '../types';
import { SettingRow } from './SettingRow';
import styles from './Rows.module.css';

interface SelectSettingProps<K extends StringSetting> extends RowFieldProps {
    name: K;
    options: SelectOption[];
}

export function SelectSetting<K extends StringSetting>({
    name,
    label,
    description,
    options,
    disabled,
}: SelectSettingProps<K>) {
    const [value, setValue] = useSettingState(name);
    return (
        <SettingRow label={label} description={description} disabled={disabled}>
            <Select
                className={styles.select}
                aria-label={label}
                options={options}
                value={value}
                disabled={disabled}
                onValueChange={(next) => setValue(next as Settings[K])}
            />
        </SettingRow>
    );
}
