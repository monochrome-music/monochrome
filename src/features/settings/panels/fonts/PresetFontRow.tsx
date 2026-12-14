import { useTranslation } from 'react-i18next';
import { FONT_PRESETS } from '@/features/theme/fonts';
import { setSettingValue, useSetting } from '@/stores/settings';
import { Select } from '@/ui';
import { SettingRow } from '../../rows/SettingRow';
import rowStyles from '../../rows/Rows.module.css';

export function PresetFontRow() {
    const { t } = useTranslation();
    const config = useSetting('fontConfig');
    const options = FONT_PRESETS.map((preset) => ({
        value: preset.value,
        label: preset.labelKey ? t(preset.labelKey) : preset.label,
    }));
    return (
        <SettingRow
            label={t('settings.appearance.font.preset.label')}
            description={t('settings.appearance.font.preset.description')}
        >
            <Select
                className={rowStyles.select}
                aria-label={t('settings.appearance.font.preset.ariaLabel')}
                options={options}
                value={config.type === 'preset' ? config.family : ''}
                onValueChange={(family) => setSettingValue('fontConfig', { type: 'preset', family })}
            />
        </SettingRow>
    );
}
