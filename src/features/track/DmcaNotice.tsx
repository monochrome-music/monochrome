import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/ui';

export function DmcaNotice() {
    const { t } = useTranslation();
    return (
        <EmptyState
            icon={<ShieldAlert />}
            title={t('catalog.dmca.title')}
            description={t('catalog.dmca.description')}
        />
    );
}
