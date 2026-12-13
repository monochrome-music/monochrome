import { LYRICS_SETTINGS } from '@/engine/lyrics/prefs';
import { SwitchRow } from '../rows/SwitchRow';
import { useDef } from '../useDef';

export function RomajiRow() {
    const [enabled, setEnabled] = useDef(LYRICS_SETTINGS.romajiMode);
    return (
        <SwitchRow
            label="Romaji Lyrics"
            description="Show Japanese lyrics in Latin characters"
            checked={enabled}
            onCheckedChange={setEnabled}
        />
    );
}
