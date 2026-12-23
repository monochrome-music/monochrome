import { useTranslation } from 'react-i18next';
import { ButtonLink } from '@/ui';
import { SettingRow } from '../rows/SettingRow';

const VERSION = import.meta.env.VITE_COMMIT_HASH ?? 'dev';

export function AboutRow() {
    const { t } = useTranslation();
    return (
        <SettingRow label="Monochrome" description={t('settings.system.about.version', { version: VERSION })}>
            <ButtonLink href="https://github.com/monochrome-music/monochrome" external size="sm">
                {t('settings.system.about.source')}
            </ButtonLink>
        </SettingRow>
    );
}
