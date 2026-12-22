import { registerSW } from 'virtual:pwa-register';
import {
    checkDesktopUpdate,
    installDesktopUpdate,
    isDesktop,
    setDesktopAutoUpdate,
    setDesktopBusy,
} from '@/engine/desktop';
import { i18n } from '@/i18n';
import { subscribeSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { isBusy, subscribeBusy, whenIdle } from '@/lib/busy';
import { usePlayer } from '@/stores/player';
import { getSettingValue } from '@/stores/settings';
import { toast } from '@/ui';

const UPDATE_TOAST = 'pwa-update';
const CHECK_EVERY_MS = 3 * 60 * 60 * 1000;

const isInUse = (): boolean => {
    const { status } = usePlayer.getState();
    return isBusy() || status === 'playing' || status === 'loading';
};

const registerDesktop = (): void => {
    const auto = getSettingValue('pwaAutoUpdate');
    setDesktopAutoUpdate(auto);
    subscribeSetting(SETTINGS.pwaAutoUpdate, setDesktopAutoUpdate);
    setDesktopBusy(isBusy());
    subscribeBusy(setDesktopBusy);
    if (import.meta.env.DEV) return;
    let told: string | null = null;
    const check = async () => {
        const version = await checkDesktopUpdate().catch(() => null);
        if (!version || version === told) return;
        told = version;
        toast(i18n.t('shell.update.title'), {
            id: UPDATE_TOAST,
            description: i18n.t('shell.update.desktopDescription', { version }),
            duration: 0,
            action: {
                label: i18n.t('shell.update.action'),
                onClick: () => void installDesktopUpdate().catch(() => toast.error(i18n.t('shell.update.failed'))),
            },
        });
    };
    if (!auto) void check();
    window.setInterval(() => void check(), CHECK_EVERY_MS);
};

export const registerPwa = (): void => {
    if (isDesktop()) {
        registerDesktop();
        return;
    }
    let requested = false;
    const reload = () => window.location.reload();
    const updateSW = registerSW({
        onNeedReload() {
            whenIdle(reload, requested ? isBusy : isInUse);
        },
        onNeedRefresh() {
            if (import.meta.env.DEV) return;
            if (getSettingValue('pwaAutoUpdate')) {
                whenIdle(() => void updateSW(true), isInUse);
                return;
            }
            toast(i18n.t('shell.update.title'), {
                id: UPDATE_TOAST,
                description: i18n.t('shell.update.webDescription'),
                duration: 0,
                action: {
                    label: i18n.t('shell.update.action'),
                    onClick: () => {
                        requested = true;
                        whenIdle(() => void updateSW(true));
                    },
                },
            });
        },
    });
};
