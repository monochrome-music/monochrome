import { useEffect } from 'react';
import { i18n } from '@/i18n';
import { toast } from '@/ui';

const NOTICE_ID = 'offline-notice';

export const useOfflineNotice = (): void => {
    useEffect(() => {
        const offline = () => toast.warning(i18n.t('shared.offline.notice'), { id: NOTICE_ID, duration: 5000 });
        const online = () => toast.dismiss(NOTICE_ID);
        window.addEventListener('offline', offline);
        window.addEventListener('online', online);
        return () => {
            window.removeEventListener('offline', offline);
            window.removeEventListener('online', online);
        };
    }, []);
};
