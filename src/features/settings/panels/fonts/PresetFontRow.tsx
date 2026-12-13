import { FONT_PRESETS } from '@/features/theme/fonts';
import { setSettingValue, useSetting } from '@/stores/settings';
import { Select } from '@/ui';
import { SettingRow } from '../../rows/SettingRow';
import rowStyles from '../../rows/Rows.module.css';

export function PresetFontRow() {
    const config = useSetting('fontConfig');
    return (
        <SettingRow label="Preset" description="Built-in font choices">
            <Select
                className={rowStyles.select}
                aria-label="Font preset"
                options={FONT_PRESETS}
                value={config.type === 'preset' ? config.family : ''}
                onValueChange={(family) => setSettingValue('fontConfig', { type: 'preset', family })}
            />
        </SettingRow>
    );
}
