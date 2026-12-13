import { useState, type ComponentType } from 'react';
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
    const { type } = useSetting('fontConfig');
    const [source, setSource] = useState<FontSource>(type);
    const SourceRow = SOURCE_ROWS[source];
    return (
        <>
            <SettingRow label="Font" description="Choose from presets, Google Fonts, URLs, or upload your own">
                <Select
                    className={rowStyles.select}
                    aria-label="Font source"
                    options={FONT_SOURCES}
                    value={source}
                    onValueChange={(value) => setSource(value as FontSource)}
                />
            </SettingRow>
            <SourceRow />
        </>
    );
}
