import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadButterchurnLibrary } from '@/engine/visualizers';
import { selectButterchurnPreset } from '@/features/visualizer/controls';
import { Select, type SelectOption } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

export function ButterchurnPresetRow() {
    const { t } = useTranslation();
    const [options, setOptions] = useState<SelectOption[] | null>(null);
    const [value, setValue] = useState('');

    useEffect(() => {
        let alive = true;
        void loadButterchurnLibrary().then(({ names }) => {
            if (!alive || names.length === 0) return;
            setOptions(names.map((name) => ({ value: name, label: name })));
            setValue((current) => current || (names[0] ?? ''));
        });
        return () => {
            alive = false;
        };
    }, []);

    const onChange = (name: string) => {
        setValue(name);
        selectButterchurnPreset(name);
    };

    return (
        <SettingRow
            label={t('settings.appearance.butterchurnPreset.label')}
            description={t('settings.appearance.butterchurnPreset.description')}
        >
            <Select
                className={styles.select}
                aria-label={t('settings.appearance.butterchurnPreset.label')}
                options={
                    options ?? [
                        { value: '', label: t('settings.appearance.butterchurnPreset.loading'), disabled: true },
                    ]
                }
                value={value}
                disabled={options === null}
                onValueChange={onChange}
            />
        </SettingRow>
    );
}
