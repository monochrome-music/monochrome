import { registerSW } from 'virtual:pwa-register';
import { isDesktop } from '@/engine/desktop';
import { getSettingValue } from '@/stores/settings';
import { toast } from '@/ui';

const UPDATE_TOAST = 'pwa-update';

export const registerPwa = (): void => {
    if (isDesktop()) return;
    const updateSW = registerSW({
        onNeedRefresh() {
            if (import.meta.env.DEV) return;
            if (getSettingValue('pwaAutoUpdate')) {
                void updateSW(true);
                return;
            }
            toast('Update Available', {
                id: UPDATE_TOAST,
                description: 'A new version of Monochrome is available.',
                duration: 0,
                action: { label: 'Update Now', onClick: () => void updateSW(true) },
            });
        },
    });
};
