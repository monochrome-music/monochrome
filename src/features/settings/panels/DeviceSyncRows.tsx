import { defaultDeviceName } from '@/engine/connect/device';
import { useConnect } from '@/stores/connect';
import { Input } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import { SwitchRow } from '../rows/SwitchRow';
import styles from '../rows/Rows.module.css';

const SYNC_LABEL = 'Sync Across Devices';
const SYNC_DESCRIPTION =
    'Mirror playback between your signed-in devices and switch where music plays. Turn off to play different songs on each device.';
const NAME_LABEL = 'Device Name';
const NAME_DESCRIPTION = 'How this device shows up on your other devices';

export function DeviceSyncRow() {
    const enabled = useConnect((state) => state.enabled);
    const setEnabled = useConnect((state) => state.setEnabled);
    return (
        <SwitchRow label={SYNC_LABEL} description={SYNC_DESCRIPTION} checked={enabled} onCheckedChange={setEnabled} />
    );
}

export function DeviceNameRow() {
    const customName = useConnect((state) => state.customName);
    const rename = useConnect((state) => state.rename);
    return (
        <SettingRow label={NAME_LABEL} description={NAME_DESCRIPTION} wide>
            <Input
                key={customName}
                wrapperClassName={styles.textInput}
                aria-label={NAME_LABEL}
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                placeholder={defaultDeviceName()}
                defaultValue={customName}
                onBlur={(event) => {
                    if (event.target.value.trim() !== customName) rename(event.target.value);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                }}
            />
        </SettingRow>
    );
}
