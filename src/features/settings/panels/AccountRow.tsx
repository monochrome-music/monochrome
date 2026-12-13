import { useAuth } from '@/stores/auth';
import { Avatar, Button, ButtonLink } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from './Panels.module.css';

export function AccountRow() {
    const user = useAuth((state) => state.user);
    const status = useAuth((state) => state.status);
    const syncError = useAuth((state) => state.syncError);
    const signOut = useAuth((state) => state.signOut);

    if (!user) {
        return (
            <SettingRow label="Account" description="Sign in to sync your library, playlists and history">
                <ButtonLink href="/account" size="sm" variant="primary">
                    {status === 'loading' ? 'Loading…' : 'Sign In'}
                </ButtonLink>
            </SettingRow>
        );
    }

    return (
        <SettingRow
            label={
                <span className={styles.account}>
                    <Avatar src={user.image} name={user.name} size="sm" />
                    {user.name}
                </span>
            }
            description={
                syncError ? <span className={styles.error}>Sync error: {syncError}</span> : (user.email ?? 'Signed in')
            }
        >
            <div className={styles.row}>
                <ButtonLink href="/account" size="sm">
                    Manage
                </ButtonLink>
                <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                    Sign Out
                </Button>
            </div>
        </SettingRow>
    );
}
