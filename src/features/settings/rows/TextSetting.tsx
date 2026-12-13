import { useSettingState } from '@/stores/settings';
import { Input } from '@/ui';
import type { RowFieldProps, StringSetting } from '../types';
import { SettingRow } from './SettingRow';
import styles from './Rows.module.css';

interface TextSettingProps extends RowFieldProps {
    name: StringSetting;
    placeholder?: string;
    secret?: boolean;
}

export function TextSetting({ name, label, description, placeholder, secret, disabled }: TextSettingProps) {
    const [value, setValue] = useSettingState(name);
    return (
        <SettingRow label={label} description={description} disabled={disabled} wide>
            <Input
                type={secret ? 'password' : 'text'}
                wrapperClassName={styles.textInput}
                aria-label={label}
                autoComplete="off"
                spellCheck={false}
                placeholder={placeholder}
                value={value}
                disabled={disabled}
                onChange={(event) => setValue(event.target.value as typeof value)}
            />
        </SettingRow>
    );
}
