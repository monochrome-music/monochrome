import { CloudOff, LogOut, Pencil, UserRound, UserRoundPlus } from 'lucide-react';
import { useLocation } from 'wouter';
import { getMyProfile } from '@/engine/accounts/profile';
import { clearCloudData } from '@/engine/accounts/sync';
import type { AuthUser } from '@/engine/types';
import { openEditProfile } from '@/features/profile/editProfileStore';
import { useQuery } from '@/features/shared';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { Avatar, Button, confirm, Skeleton, toast } from '@/ui';
import styles from './Account.module.css';

const clearCloud = async () => {
    const confirmed = await confirm({
        title: 'Delete cloud data?',
        description: 'Are you sure you want to delete ALL your data from the cloud? This cannot be undone.',
        confirmLabel: 'Delete everything',
        danger: true,
    });
    if (!confirmed) return;
    try {
        await clearCloudData();
        toast.success('Cloud data deleted');
        await useAuth.getState().signOut();
    } catch (error) {
        toast.error('Could not delete cloud data', { description: errorMessage(error) });
    }
};

function ProfileActions({ username, onEdit }: { username: string | undefined; onEdit: (() => void) | null }) {
    const [, navigate] = useLocation();
    return (
        <div className={styles.buttons}>
            {username && (
                <Button variant="primary" pill icon={<UserRound />} onClick={() => navigate(`/user/@${username}`)}>
                    View profile
                </Button>
            )}
            <Button
                variant="secondary"
                pill
                icon={username ? <Pencil /> : <UserRoundPlus />}
                disabled={!onEdit}
                onClick={onEdit ?? undefined}
            >
                {username ? 'Edit profile' : 'Create profile'}
            </Button>
            <Button variant="ghost" pill icon={<LogOut />} onClick={() => void useAuth.getState().signOut()}>
                Sign out
            </Button>
        </div>
    );
}

function DangerZone() {
    return (
        <section className={styles.panel} aria-labelledby="account-danger">
            <h2 id="account-danger" className={styles.panelTitle}>
                Danger zone
            </h2>
            <p className={styles.text}>
                Remove your synced library, playlists, folders and history from the cloud. Data on this device is kept.
            </p>
            <div className={styles.buttons}>
                <Button variant="danger" pill icon={<CloudOff />} onClick={() => void clearCloud()}>
                    Delete cloud data
                </Button>
            </div>
        </section>
    );
}

export function AccountDetails({ user }: { user: AuthUser }) {
    const syncError = useAuth((state) => state.syncError);
    const profile = useQuery(`profile:${user.id}`, () => getMyProfile());
    const data = profile.data;
    const username = data?.username;
    const name = data?.displayName || user.name;

    return (
        <>
            <section className={styles.panel} aria-label="Your account">
                <div className={styles.identity}>
                    <Avatar src={data?.avatarUrl ?? user.image} name={name} size="xl" />
                    <div className={styles.who}>
                        <span className={styles.name}>{name}</span>
                        {profile.loading && !data ? (
                            <Skeleton width="8rem" height="var(--text-sm)" radius="sm" />
                        ) : (
                            <span className={styles.sub}>
                                {username ? `@${username}` : 'No public profile yet'}
                                {user.email && ` · ${user.email}`}
                            </span>
                        )}
                    </div>
                </div>
                <p className={styles.text}>Your library syncs across devices while you are signed in.</p>
                {syncError && (
                    <p className={styles.error} role="alert">
                        Sync problem: {syncError}
                    </p>
                )}
                {profile.error && (
                    <div className={styles.error} role="alert">
                        Could not load your profile.
                        <Button variant="ghost" size="sm" onClick={profile.reload}>
                            Retry
                        </Button>
                    </div>
                )}
                <ProfileActions
                    username={username}
                    onEdit={data ? () => openEditProfile(data, () => profile.reload()) : null}
                />
            </section>
            <DangerZone />
        </>
    );
}
