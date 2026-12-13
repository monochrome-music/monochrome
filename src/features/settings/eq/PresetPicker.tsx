import { Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { EQ, deleteCustomPreset, saveCustomPreset } from '@/engine/audio/eq-storage';
import { presetsForBandCount } from '@/engine/audio/eq-presets';
import { Button, IconButton, Input, Select, toast } from '@/ui';
import { useDef } from '../useDef';
import styles from './Eq.module.css';

interface PresetPickerProps {
    bandCount: number;
    gains: readonly number[];
    value: string;
    onApply: (key: string, gains: number[]) => void;
}

export function PresetPicker({ bandCount, gains, value, onApply }: PresetPickerProps) {
    const [custom] = useDef(EQ.customPresets);
    const [name, setName] = useState('');
    const builtIn = presetsForBandCount(bandCount);
    const options = [
        { value: '', label: 'Custom' },
        ...Object.entries(builtIn).map(([key, preset]) => ({ value: key, label: preset.name })),
        ...Object.entries(custom).map(([key, preset]) => ({ value: key, label: `★ ${preset.name}` })),
    ];

    const apply = (key: string) => {
        const preset = custom[key] ?? builtIn[key];
        if (preset) onApply(key, preset.gains);
    };

    const save = () => {
        const id = saveCustomPreset(name, gains);
        if (!id) return toast.error('Enter a preset name');
        setName('');
        onApply(id, [...gains]);
        toast.success('Preset saved');
    };

    return (
        <div className={styles.toolbar}>
            <Select
                aria-label="Preset"
                wrapperClassName={styles.grow}
                options={options}
                value={value}
                onValueChange={apply}
            />
            {custom[value] && (
                <IconButton
                    label="Delete preset"
                    icon={<Trash2 />}
                    onClick={() => {
                        deleteCustomPreset(value);
                        onApply('', [...gains]);
                    }}
                />
            )}
            <Input
                aria-label="New preset name"
                placeholder="Preset name"
                wrapperClassName={styles.grow}
                value={name}
                maxLength={50}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && save()}
            />
            <Button variant="secondary" icon={<Save />} onClick={save} disabled={!name.trim()}>
                Save
            </Button>
        </div>
    );
}
