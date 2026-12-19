import { useTranslation } from 'react-i18next';
import { useSettingState } from '@/stores/settings';
import { useOutputStatus } from '@/stores/output';
import { Switch } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from '../rows/Rows.module.css';
import { describeOutput } from './exclusive-status';

export function ExclusiveModeRow() {
    const { t } = useTranslation();
    const [enabled, setEnabled] = useSettingState('exclusiveMode');
    const status = useOutputStatus();
    const label = t('settings.audio.exclusiveMode.label');
    const output = enabled ? describeOutput(status) : null;
    const description = (
        <>
            {t('settings.audio.exclusiveMode.description')}
            {output && (
                <span className={styles.outputStatus} data-tone={output.tone ?? undefined} role="status">
                    {output.text}
                </span>
            )}
            {output?.volumeNote && <span className={styles.outputStatus}>{output.volumeNote}</span>}
        </>
    );
    return (
        <SettingRow label={label} description={description}>
            <Switch checked={enabled} onCheckedChange={setEnabled} label={label} />
        </SettingRow>
    );
}
