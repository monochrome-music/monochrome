import { useState, type FormEvent } from 'react';
import { googleFontFamily } from '@/features/theme/fonts';
import { getSettingValue, setSettingValue } from '@/stores/settings';
import { Button, Input } from '@/ui';
import { SettingRow } from '../../rows/SettingRow';
import rowStyles from '../../rows/Rows.module.css';
import styles from './Fonts.module.css';

const initialFamily = () => {
    const config = getSettingValue('fontConfig');
    return config.type === 'google' ? config.family : '';
};

export function GoogleFontRow() {
    const [input, setInput] = useState(initialFamily);
    const family = googleFontFamily(input);

    const apply = (event: FormEvent) => {
        event.preventDefault();
        setSettingValue('fontConfig', { type: 'google', family });
    };

    return (
        <SettingRow label="Google Font" description="Font name or a fonts.google.com link" wide>
            <form className={styles.form} onSubmit={apply}>
                <Input
                    wrapperClassName={rowStyles.textInput}
                    aria-label="Google Font"
                    placeholder="IBM Plex Mono"
                    autoComplete="off"
                    spellCheck={false}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                />
                <Button type="submit" size="sm" disabled={!family}>
                    Apply
                </Button>
            </form>
        </SettingRow>
    );
}
