import { useEffect, useState } from 'react';
import { getEditorsPicksSources } from '@/engine/api/editors-picks';
import { useSettingState } from '@/stores/settings';
import { Select, type SelectOption } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

const CURRENT: SelectOption = { value: 'current', label: 'Current' };

export function EditorsPicksSourceRow() {
    const [source, setSource] = useSettingState('homeEditorsPicksSource');
    const [options, setOptions] = useState<SelectOption[]>([CURRENT]);

    useEffect(() => {
        const controller = new AbortController();
        getEditorsPicksSources({ signal: controller.signal })
            .then((sources) =>
                setOptions([CURRENT, ...sources.map((entry) => ({ value: entry.file, label: entry.label }))])
            )
            .catch(() => undefined);
        return () => controller.abort();
    }, []);

    const known = options.some((option) => option.value === source);
    return (
        <SettingRow label="Editor's Picks Source" description="Which editor's picks list to show">
            <Select
                className={styles.select}
                aria-label="Editor's Picks Source"
                options={known ? options : [...options, { value: source, label: source }]}
                value={source}
                onValueChange={setSource}
            />
        </SettingRow>
    );
}
