import { useTranslation } from 'react-i18next';
import { clearCloudData } from '@/engine/accounts/sync';
import { offlineSupported } from '@/engine/offline/files';
import { clearOffline } from '@/engine/offline/library';
import { i18n } from '@/i18n';
import { useAuth } from '@/stores/auth';
import { Button, confirm, toast } from '@/ui';
import { SettingRow } from '../rows/SettingRow';

const RESET_PENDING_KEY = 'monochrome-reset-pending';

const resetLocalData = async () => {
    const ok = await confirm({
        title: i18n.t('settings.system.resetLocalData.confirm.title'),
        description: offlineSupported
            ? i18n.t('settings.system.resetLocalData.confirm.descriptionOffline')
            : i18n.t('settings.system.resetLocalData.confirm.description'),
        confirmLabel: i18n.t('settings.system.resetLocalData.confirm.confirm'),
        danger: true,
    });
    if (!ok) return;
    await clearOffline().catch(() => undefined);
    localStorage.setItem(RESET_PENDING_KEY, '1');
    window.location.reload();
};

const clearCloud = async () => {
    const ok = await confirm({
        title: i18n.t('settings.system.clearCloudData.confirm.title'),
        description: i18n.t('settings.system.clearCloudData.confirm.description'),
        confirmLabel: i18n.t('common.actions.delete'),
        danger: true,
    });
    if (!ok) return;
    try {
        await clearCloudData();
        await useAuth.getState().signOut();
        toast.success(i18n.t('settings.system.clearCloudData.done'));
    } catch (error) {
        toast.error(error instanceof Error ? error.message : i18n.t('settings.system.clearCloudData.failed'));
    }
};

export function ResetLocalDataRow() {
    const { t } = useTranslation();
    return (
        <SettingRow
            label={t('settings.system.resetLocalData.label')}
            description={t('settings.system.resetLocalData.rowDescription')}
        >
            <Button variant="danger" size="sm" onClick={() => void resetLocalData()}>
                {t('settings.system.resetLocalData.action')}
            </Button>
        </SettingRow>
    );
}

export function ClearCloudDataRow() {
    const { t } = useTranslation();
    const signedIn = useAuth((state) => state.user !== null);
    if (!signedIn) return null;
    return (
        <SettingRow
            label={t('settings.system.clearCloudData.label')}
            description={t('settings.system.clearCloudData.rowDescription')}
        >
            <Button variant="danger" size="sm" onClick={() => void clearCloud()}>
                {t('settings.system.clearCloudData.action')}
            </Button>
        </SettingRow>
    );
}
