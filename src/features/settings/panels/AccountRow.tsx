import { useTranslation } from 'react-i18next';
import { useAuth } from '@/stores/auth';
import { Avatar, Button, ButtonLink } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from './Panels.module.css';

export function AccountRow() {
    const { t } = useTranslation();
    const user = useAuth((state) => state.user);
    const status = useAuth((state) => state.status);
    const syncError = useAuth((state) => state.syncError);
    const signOut = useAuth((state) => state.signOut);

    if (!user) {
        return (
            <SettingRow label={t('settings.system.account.label')} description={t('settings.system.account.signedOut')}>
                <ButtonLink href="/account" size="sm" variant="primary">
                    {status === 'loading' ? t('common.state.loading') : t('settings.system.account.signIn')}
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
                syncError ? (
                    <span className={styles.error}>{t('settings.system.account.syncError', { error: syncError })}</span>
                ) : (
                    (user.email ?? t('settings.system.account.signedIn'))
                )
            }
        >
            <div className={styles.row}>
                <ButtonLink href="/account" size="sm">
                    {t('settings.system.account.manage')}
                </ButtonLink>
                <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                    {t('settings.system.account.signOut')}
                </Button>
            </div>
        </SettingRow>
    );
}
