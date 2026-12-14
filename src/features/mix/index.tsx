import { useTranslation } from 'react-i18next';
import { Unavailable } from '@/features/shared';

export default function MixPage() {
    const { t } = useTranslation();
    return (
        <>
            <title>{t('catalog.mix.title')}</title>
            <Unavailable description={t('catalog.mix.description')} />
        </>
    );
}
