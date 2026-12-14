import { Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EQ, deleteCustomPreset, saveCustomPreset } from '@/engine/audio/eq-storage';
import { presetsForBandCount } from '@/engine/audio/eq-presets';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { Button, IconButton, Input, Select, toast } from '@/ui';
import { useDef } from '../useDef';
import styles from './Eq.module.css';

const BUILT_IN_NAMES: Record<string, MessageKey> = {
    flat: 'settings.eq.presets.flat',
    bass_boost: 'settings.eq.presets.bassBoost',
    bass_reducer: 'settings.eq.presets.bassReducer',
    treble_boost: 'settings.eq.presets.trebleBoost',
    treble_reducer: 'settings.eq.presets.trebleReducer',
    vocal_boost: 'settings.eq.presets.vocalBoost',
    loudness: 'settings.eq.presets.loudness',
    rock: 'settings.eq.presets.rock',
    pop: 'settings.eq.presets.pop',
    classical: 'settings.eq.presets.classical',
    jazz: 'settings.eq.presets.jazz',
    electronic: 'settings.eq.presets.electronic',
    hip_hop: 'settings.eq.presets.hipHop',
    r_and_b: 'settings.eq.presets.rAndB',
    acoustic: 'settings.eq.presets.acoustic',
    podcast: 'settings.eq.presets.podcast',
};

interface PresetPickerProps {
    bandCount: number;
    gains: readonly number[];
    value: string;
    onApply: (key: string, gains: number[]) => void;
}

export function PresetPicker({ bandCount, gains, value, onApply }: PresetPickerProps) {
    const { t } = useTranslation();
    const [custom] = useDef(EQ.customPresets);
    const [name, setName] = useState('');
    const builtIn = presetsForBandCount(bandCount);
    const options = [
        { value: '', label: t('settings.eq.presets.custom') },
        ...Object.entries(builtIn).map(([key, preset]) => {
            const nameKey = BUILT_IN_NAMES[key];
            return { value: key, label: nameKey ? t(nameKey) : preset.name };
        }),
        ...Object.entries(custom).map(([key, preset]) => ({
            value: key,
            label: t('settings.eq.presets.customItem', { name: preset.name }),
        })),
    ];

    const apply = (key: string) => {
        const preset = custom[key] ?? builtIn[key];
        if (preset) onApply(key, preset.gains);
    };

    const save = () => {
        const id = saveCustomPreset(name, gains);
        if (!id) return toast.error(i18n.t('settings.eq.presets.nameRequired'));
        setName('');
        onApply(id, [...gains]);
        toast.success(i18n.t('settings.eq.presets.saved'));
    };

    return (
        <div className={styles.toolbar}>
            <Select
                aria-label={t('settings.eq.presets.label')}
                wrapperClassName={styles.grow}
                options={options}
                value={value}
                onValueChange={apply}
            />
            {custom[value] && (
                <IconButton
                    label={t('settings.eq.presets.delete')}
                    icon={<Trash2 />}
                    onClick={() => {
                        deleteCustomPreset(value);
                        onApply('', [...gains]);
                    }}
                />
            )}
            <Input
                aria-label={t('settings.eq.presets.newName')}
                placeholder={t('settings.eq.presets.name')}
                wrapperClassName={styles.grow}
                value={name}
                maxLength={50}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && save()}
            />
            <Button variant="secondary" icon={<Save />} onClick={save} disabled={!name.trim()}>
                {t('common.actions.save')}
            </Button>
        </div>
    );
}
