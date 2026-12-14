import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getSettingValue, setSettingValue } from '@/stores/settings';
import { Button, Input } from '@/ui';
import { SettingRow } from '../../rows/SettingRow';
import rowStyles from '../../rows/Rows.module.css';
import styles from './Fonts.module.css';

const EXAMPLE_URL = 'https://example.com/font.woff2';

const urlConfig = () => {
    const config = getSettingValue('fontConfig');
    return config.type === 'url' ? config : null;
};

export function UrlFontRow() {
    const { t } = useTranslation();
    const [url, setUrl] = useState(() => urlConfig()?.url ?? '');
    const [name, setName] = useState(() => urlConfig()?.family ?? '');

    const apply = (event: FormEvent) => {
        event.preventDefault();
        setSettingValue('fontConfig', { type: 'url', family: name.trim() || 'CustomFont', url: url.trim() });
    };

    return (
        <SettingRow
            label={t('settings.appearance.font.url.label')}
            description={t('settings.appearance.font.url.description')}
            wide
        >
            <form className={styles.form} onSubmit={apply}>
                <Input
                    wrapperClassName={rowStyles.textInput}
                    aria-label={t('settings.appearance.font.url.label')}
                    placeholder={EXAMPLE_URL}
                    autoComplete="off"
                    spellCheck={false}
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                />
                <Input
                    wrapperClassName={styles.nameInput}
                    aria-label={t('settings.appearance.font.url.nameLabel')}
                    placeholder={t('settings.appearance.font.url.namePlaceholder')}
                    autoComplete="off"
                    spellCheck={false}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                />
                <Button type="submit" size="sm" disabled={!url.trim()}>
                    {t('common.actions.apply')}
                </Button>
            </form>
        </SettingRow>
    );
}
