import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { googleFontFamily } from '@/features/theme/fonts';
import { getSettingValue, setSettingValue } from '@/stores/settings';
import { Button, Input } from '@/ui';
import { SettingRow } from '../../rows/SettingRow';
import rowStyles from '../../rows/Rows.module.css';
import styles from './Fonts.module.css';

const EXAMPLE_FAMILY = 'IBM Plex Mono';

const initialFamily = () => {
    const config = getSettingValue('fontConfig');
    return config.type === 'google' ? config.family : '';
};

export function GoogleFontRow() {
    const { t } = useTranslation();
    const [input, setInput] = useState(initialFamily);
    const family = googleFontFamily(input);

    const apply = (event: FormEvent) => {
        event.preventDefault();
        setSettingValue('fontConfig', { type: 'google', family });
    };

    return (
        <SettingRow
            label={t('settings.appearance.font.google.label')}
            description={t('settings.appearance.font.google.description')}
            wide
        >
            <form className={styles.form} onSubmit={apply}>
                <Input
                    wrapperClassName={rowStyles.textInput}
                    aria-label={t('settings.appearance.font.google.label')}
                    placeholder={EXAMPLE_FAMILY}
                    autoComplete="off"
                    spellCheck={false}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                />
                <Button type="submit" size="sm" disabled={!family}>
                    {t('common.actions.apply')}
                </Button>
            </form>
        </SettingRow>
    );
}
