import { useTranslation } from 'react-i18next';
import { VERSION } from '@/lib/version';
import { SettingRow } from '../rows/SettingRow';
import { UpdateButton } from './UpdateButton';

export function UpdateRow() {
    const { t } = useTranslation();
    return (
        <SettingRow
            label={t('settings.system.about.check')}
            description={t('settings.system.about.version', { version: VERSION })}
        >
            <UpdateButton />
        </SettingRow>
    );
}
