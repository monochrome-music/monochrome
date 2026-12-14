import { useTranslation } from 'react-i18next';
import type { MessageKey } from '@/i18n/keys';
import { THEMES, type CustomTheme } from '@/engine/storage/settings-schema';
import { THEME_LABELS, withCustomDefaults } from '@/features/theme/theme';
import { useSettingState } from '@/stores/settings';
import { Button } from '@/ui';
import styles from './ThemePicker.module.css';

const CUSTOM_FIELDS: { key: keyof CustomTheme; label: MessageKey }[] = [
    { key: 'background', label: 'settings.appearance.theme.custom.background' },
    { key: 'foreground', label: 'settings.appearance.theme.custom.text' },
    { key: 'highlight', label: 'settings.appearance.theme.custom.accent' },
    { key: 'secondary', label: 'settings.appearance.theme.custom.surface' },
    { key: 'border', label: 'settings.appearance.theme.custom.border' },
];

function CustomEditor() {
    const { t } = useTranslation();
    const [stored, setCustom] = useSettingState('customTheme');
    const custom = withCustomDefaults(stored);
    return (
        <div className={styles.editor}>
            {CUSTOM_FIELDS.map(({ key, label }) => (
                <label key={key} className={styles.color}>
                    <input
                        type="color"
                        value={custom[key]}
                        onChange={(event) => setCustom({ ...custom, [key]: event.target.value })}
                    />
                    <span>{t(label)}</span>
                </label>
            ))}
            <Button size="sm" onClick={() => setCustom(withCustomDefaults({}))}>
                {t('common.actions.reset')}
            </Button>
        </div>
    );
}

export function ThemePicker() {
    const { t } = useTranslation();
    const [active, setTheme] = useSettingState('theme');
    return (
        <div className={styles.block}>
            <div className={styles.grid} role="radiogroup" aria-label={t('settings.appearance.theme.label')}>
                {THEMES.map((theme) => (
                    <button
                        key={theme}
                        type="button"
                        role="radio"
                        aria-checked={active === theme}
                        className={styles.option}
                        onClick={() => setTheme(theme)}
                    >
                        {t(THEME_LABELS[theme])}
                    </button>
                ))}
            </div>
            {active === 'custom' && <CustomEditor />}
        </div>
    );
}
