import { useTranslation } from 'react-i18next';
import { defaultDeviceName } from '@/engine/connect/device';
import { useConnect } from '@/stores/connect';
import { Input } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import { SwitchRow } from '../rows/SwitchRow';
import styles from '../rows/Rows.module.css';

export function DeviceSyncRow() {
    const { t } = useTranslation();
    const enabled = useConnect((state) => state.enabled);
    const setEnabled = useConnect((state) => state.setEnabled);
    return (
        <SwitchRow
            label={t('settings.audio.deviceSync.label')}
            description={t('settings.audio.deviceSync.description')}
            checked={enabled}
            onCheckedChange={setEnabled}
        />
    );
}

export function DeviceNameRow() {
    const { t } = useTranslation();
    const customName = useConnect((state) => state.customName);
    const rename = useConnect((state) => state.rename);
    return (
        <SettingRow
            label={t('settings.audio.deviceName.label')}
            description={t('settings.audio.deviceName.description')}
            wide
        >
            <Input
                key={customName}
                wrapperClassName={styles.textInput}
                aria-label={t('settings.audio.deviceName.label')}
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
