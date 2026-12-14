import { CloudOff, LogOut, Pencil, UserRound, UserRoundPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { getMyProfile } from '@/engine/accounts/profile';
import { clearCloudData } from '@/engine/accounts/sync';
import type { AuthUser } from '@/engine/types';
import { openEditProfile } from '@/features/profile/editProfileStore';
import { useQuery } from '@/features/shared';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { Avatar, Button, confirm, Skeleton, toast } from '@/ui';
import styles from './Account.module.css';

const SEPARATOR = ' · ';

const clearCloud = async () => {
    const confirmed = await confirm({
        title: i18n.t('account.details.deleteConfirm.title'),
        description: i18n.t('account.details.deleteConfirm.description'),
        confirmLabel: i18n.t('account.details.deleteConfirm.confirm'),
        danger: true,
    });
    if (!confirmed) return;
    try {
        await clearCloudData();
        toast.success(i18n.t('account.details.deleted'));
        await useAuth.getState().signOut();
    } catch (error) {
        toast.error(i18n.t('account.details.deleteFailed'), { description: errorMessage(error) });
    }
};

function ProfileActions({ username, onEdit }: { username: string | undefined; onEdit: (() => void) | null }) {
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    return (
        <div className={styles.buttons}>
            {username && (
                <Button variant="primary" pill icon={<UserRound />} onClick={() => navigate(`/user/@${username}`)}>
                    {t('account.details.viewProfile')}
                </Button>
            )}
            <Button
                variant="secondary"
                pill
                icon={username ? <Pencil /> : <UserRoundPlus />}
                disabled={!onEdit}
                onClick={onEdit ?? undefined}
            >
                {username ? t('account.profile.edit') : t('account.profile.create')}
            </Button>
            <Button variant="ghost" pill icon={<LogOut />} onClick={() => void useAuth.getState().signOut()}>
                {t('common.actions.signOut')}
            </Button>
        </div>
    );
}

function DangerZone() {
    const { t } = useTranslation();
    return (
        <section className={styles.panel} aria-labelledby="account-danger">
            <h2 id="account-danger" className={styles.panelTitle}>
                {t('account.details.dangerZone')}
            </h2>
            <p className={styles.text}>{t('account.details.dangerDescription')}</p>
            <div className={styles.buttons}>
                <Button variant="danger" pill icon={<CloudOff />} onClick={() => void clearCloud()}>
                    {t('account.details.deleteCloud')}
                </Button>
            </div>
        </section>
    );
}

export function AccountDetails({ user }: { user: AuthUser }) {
    const { t } = useTranslation();
    const syncError = useAuth((state) => state.syncError);
    const profile = useQuery(`profile:${user.id}`, () => getMyProfile());
    const data = profile.data;
    const username = data?.username;
    const name = data?.displayName || user.name;

    return (
        <>
            <section className={styles.panel} aria-label={t('account.details.label')}>
                <div className={styles.identity}>
                    <Avatar src={data?.avatarUrl ?? user.image} name={name} size="xl" />
                    <div className={styles.who}>
                        <span className={styles.name}>{name}</span>
                        {profile.loading && !data ? (
                            <Skeleton width="8rem" height="var(--text-sm)" radius="sm" />
                        ) : (
                            <span className={styles.sub}>
                                {username ? `@${username}` : t('account.details.noProfile')}
                                {user.email && `${SEPARATOR}${user.email}`}
                            </span>
                        )}
                    </div>
                </div>
                <p className={styles.text}>{t('account.details.syncInfo')}</p>
                {syncError && (
                    <p className={styles.error} role="alert">
                        {t('account.details.syncError', { error: syncError })}
                    </p>
                )}
                {profile.error && (
                    <div className={styles.error} role="alert">
                        {t('account.details.profileFailed')}
                        <Button variant="ghost" size="sm" onClick={profile.reload}>
                            {t('common.actions.retry')}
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
