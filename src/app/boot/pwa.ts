import { registerSW } from 'virtual:pwa-register';
import { checkDesktopUpdate, installDesktopUpdate, isDesktop, setDesktopAutoUpdate } from '@/engine/desktop';
import { subscribeSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { getSettingValue } from '@/stores/settings';
import { toast } from '@/ui';

const UPDATE_TOAST = 'pwa-update';

const registerDesktop = (): void => {
    const auto = getSettingValue('pwaAutoUpdate');
    setDesktopAutoUpdate(auto);
    subscribeSetting(SETTINGS.pwaAutoUpdate, setDesktopAutoUpdate);
    if (auto || import.meta.env.DEV) return;
    void checkDesktopUpdate().then((version) => {
        if (!version) return;
        toast('Update Available', {
            id: UPDATE_TOAST,
            description: `Monochrome ${version} is available.`,
            duration: 0,
            action: {
                label: 'Update Now',
                onClick: () => void installDesktopUpdate().catch(() => toast.error('Update failed')),
            },
        });
    });
};

export const registerPwa = (): void => {
    if (isDesktop()) {
        registerDesktop();
        return;
    }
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
