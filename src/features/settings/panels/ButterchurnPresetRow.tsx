import { useEffect, useState } from 'react';
import { loadButterchurnLibrary } from '@/engine/visualizers';
import { selectButterchurnPreset } from '@/features/visualizer/controls';
import { Select, type SelectOption } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';

const LOADING: SelectOption[] = [{ value: '', label: 'Loading...', disabled: true }];

export function ButterchurnPresetRow() {
    const [options, setOptions] = useState<SelectOption[]>(LOADING);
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
        <SettingRow label="Butterchurn Preset" description="Select a specific preset">
            <Select
                className={styles.select}
                aria-label="Butterchurn Preset"
                options={options}
                value={value}
                disabled={options === LOADING}
                onValueChange={onChange}
            />
        </SettingRow>
    );
}
