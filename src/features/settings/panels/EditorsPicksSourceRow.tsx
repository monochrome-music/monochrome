import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getEditorsPicksSources } from '@/engine/api/editors-picks';
import { useSettingState } from '@/stores/settings';
import { Select, type SelectOption } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

export function EditorsPicksSourceRow() {
    const { t } = useTranslation();
    const [source, setSource] = useSettingState('homeEditorsPicksSource');
    const [sources, setSources] = useState<SelectOption[]>([]);

    useEffect(() => {
        const controller = new AbortController();
        getEditorsPicksSources({ signal: controller.signal })
            .then((entries) => setSources(entries.map((entry) => ({ value: entry.file, label: entry.label }))))
            .catch(() => undefined);
        return () => controller.abort();
    }, []);

    const options = [{ value: 'current', label: t('settings.interface.editorsPicksSource.current') }, ...sources];
    const known = options.some((option) => option.value === source);
    return (
        <SettingRow
            label={t('settings.interface.editorsPicksSource.label')}
            description={t('settings.interface.editorsPicksSource.description')}
        >
            <Select
                className={styles.select}
                aria-label={t('settings.interface.editorsPicksSource.label')}
                options={known ? options : [...options, { value: source, label: source }]}
                value={source}
                onValueChange={setSource}
            />
        </SettingRow>
    );
}
