import { clearCloudData } from '@/engine/accounts/sync';
import { offlineSupported } from '@/engine/offline/files';
import { clearOffline } from '@/engine/offline/library';
import { useAuth } from '@/stores/auth';
import { Button, confirm, toast } from '@/ui';
import { SettingRow } from '../rows/SettingRow';

const RESET_PENDING_KEY = 'monochrome-reset-pending';

const resetLocalData = async () => {
    const ok = await confirm({
        title: 'Reset local data?',
        description: `This clears your local library, settings, cache${offlineSupported ? ' and offline downloads' : ''} on this device. Cloud sync is kept.`,
        confirmLabel: 'Reset',
        danger: true,
    });
    if (!ok) return;
    await clearOffline().catch(() => undefined);
    localStorage.setItem(RESET_PENDING_KEY, '1');
    window.location.reload();
};

const clearCloud = async () => {
    const ok = await confirm({
        title: 'Delete cloud data?',
        description: 'This deletes everything synced to your account. It cannot be undone.',
        confirmLabel: 'Delete',
        danger: true,
    });
    if (!ok) return;
    try {
        await clearCloudData();
        await useAuth.getState().signOut();
        toast.success('Cloud data deleted');
    } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not delete cloud data');
    }
};

export function ResetLocalDataRow() {
    return (
        <SettingRow label="Reset Local Data" description="Clear all local storage and cache (cloud sync is kept)">
            <Button variant="danger" size="sm" onClick={() => void resetLocalData()}>
                Reset
            </Button>
        </SettingRow>
    );
}

export function ClearCloudDataRow() {
    const signedIn = useAuth((state) => state.user !== null);
    if (!signedIn) return null;
    return (
        <SettingRow label="Clear Cloud Data" description="Delete all your data from the cloud; cannot be undone">
            <Button variant="danger" size="sm" onClick={() => void clearCloud()}>
                Clear
            </Button>
        </SettingRow>
    );
}
