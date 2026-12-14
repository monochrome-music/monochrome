import { registerSW } from 'virtual:pwa-register';
import { checkDesktopUpdate, installDesktopUpdate, isDesktop, setDesktopAutoUpdate } from '@/engine/desktop';
import { i18n } from '@/i18n';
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
        toast(i18n.t('shell.update.title'), {
            id: UPDATE_TOAST,
            description: i18n.t('shell.update.desktopDescription', { version }),
            duration: 0,
            action: {
                label: i18n.t('shell.update.action'),
                onClick: () => void installDesktopUpdate().catch(() => toast.error(i18n.t('shell.update.failed'))),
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
            toast(i18n.t('shell.update.title'), {
                id: UPDATE_TOAST,
                description: i18n.t('shell.update.webDescription'),
                duration: 0,
                action: { label: i18n.t('shell.update.action'), onClick: () => void updateSW(true) },
            });
        },
    });
};
