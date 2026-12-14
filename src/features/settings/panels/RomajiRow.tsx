import { useTranslation } from 'react-i18next';
import { LYRICS_SETTINGS } from '@/engine/lyrics/prefs';
import { SwitchRow } from '../rows/SwitchRow';
import { useDef } from '../useDef';

export function RomajiRow() {
    const { t } = useTranslation();
    const [enabled, setEnabled] = useDef(LYRICS_SETTINGS.romajiMode);
    return (
        <SwitchRow
            label={t('settings.interface.romaji.label')}
            description={t('settings.interface.romaji.description')}
            checked={enabled}
            onCheckedChange={setEnabled}
        />
    );
}
