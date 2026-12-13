import { THEMES, type CustomTheme } from '@/engine/storage/settings-schema';
import { THEME_LABELS, withCustomDefaults } from '@/features/theme/theme';
import { useSettingState } from '@/stores/settings';
import { Button } from '@/ui';
import styles from './ThemePicker.module.css';

const CUSTOM_FIELDS: { key: keyof CustomTheme; label: string }[] = [
    { key: 'background', label: 'Background' },
    { key: 'foreground', label: 'Text' },
    { key: 'highlight', label: 'Accent' },
    { key: 'secondary', label: 'Surface' },
    { key: 'border', label: 'Border' },
];

function CustomEditor() {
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
                    <span>{label}</span>
                </label>
            ))}
            <Button size="sm" onClick={() => setCustom(withCustomDefaults({}))}>
                Reset
            </Button>
        </div>
    );
}

export function ThemePicker() {
    const [active, setTheme] = useSettingState('theme');
    return (
        <div className={styles.block}>
            <div className={styles.grid} role="radiogroup" aria-label="Theme">
                {THEMES.map((theme) => (
                    <button
                        key={theme}
                        type="button"
                        role="radio"
                        aria-checked={active === theme}
                        className={styles.option}
                        onClick={() => setTheme(theme)}
                    >
                        {THEME_LABELS[theme]}
                    </button>
                ))}
            </div>
            {active === 'custom' && <CustomEditor />}
        </div>
    );
}
