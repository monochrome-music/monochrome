import { useTranslation } from 'react-i18next';
import { SettingRow } from '../rows/SettingRow';
import { UpdateButton } from './UpdateButton';

const VERSION = import.meta.env.VITE_COMMIT_HASH ?? 'dev';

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
