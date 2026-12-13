import { useEffect } from 'react';
import { toast } from '@/ui';

const NOTICE_ID = 'offline-notice';

export const useOfflineNotice = (): void => {
    useEffect(() => {
        const offline = () =>
            toast.warning('You are offline. Some features may not work.', { id: NOTICE_ID, duration: 5000 });
        const online = () => toast.dismiss(NOTICE_ID);
        window.addEventListener('offline', offline);
        window.addEventListener('online', online);
        return () => {
            window.removeEventListener('offline', offline);
            window.removeEventListener('online', online);
        };
    }, []);
};
