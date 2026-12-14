import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { FONT_SOURCES, type FontSource } from '@/features/theme/fonts';
import { useSetting } from '@/stores/settings';
import { Select } from '@/ui';
import { SettingRow } from '../../rows/SettingRow';
import rowStyles from '../../rows/Rows.module.css';
import { GoogleFontRow } from './GoogleFontRow';
import { PresetFontRow } from './PresetFontRow';
import { UploadedFonts } from './UploadedFonts';
import { UrlFontRow } from './UrlFontRow';

const SOURCE_ROWS: Record<FontSource, ComponentType> = {
    preset: PresetFontRow,
    google: GoogleFontRow,
    url: UrlFontRow,
    uploaded: UploadedFonts,
};

export function FontRows() {
    const { t } = useTranslation();
    const { type } = useSetting('fontConfig');
    const [source, setSource] = useState<FontSource>(type);
    const SourceRow = SOURCE_ROWS[source];
    return (
        <>
            <SettingRow
                label={t('settings.appearance.font.label')}
                description={t('settings.appearance.font.description')}
            >
                <Select
                    className={rowStyles.select}
                    aria-label={t('settings.appearance.font.sourceLabel')}
                    options={FONT_SOURCES.map((option) => ({ value: option.value, label: t(option.label) }))}
                    value={source}
                    onValueChange={(value) => setSource(value as FontSource)}
                />
            </SettingRow>
            <SourceRow />
        </>
    );
}
