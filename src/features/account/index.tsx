import { useTranslation } from 'react-i18next';
import { useAuth } from '@/stores/auth';
import { PageHeader, Skeleton } from '@/ui';
import styles from './Account.module.css';
import { AccountDetails } from './AccountDetails';
import { SignInPanel } from './SignInPanel';

function AccountSkeleton() {
    const { t } = useTranslation();
    return (
        <section className={styles.panel} aria-busy="true" aria-label={t('account.details.loading')}>
            <div className={styles.identity}>
                <Skeleton width="var(--size-xl)" height="var(--size-xl)" radius="full" />
                <div className={styles.who}>
                    <Skeleton width="10rem" height="var(--text-lg)" radius="sm" />
                    <Skeleton width="6rem" height="var(--text-sm)" radius="sm" />
                </div>
            </div>
        </section>
    );
}

export default function AccountPage() {
    const { t } = useTranslation();
    const status = useAuth((state) => state.status);
    const user = useAuth((state) => state.user);

    return (
        <div className={styles.page}>
            <PageHeader title={t('account.menu.label')} />
            {user ? <AccountDetails user={user} /> : status === 'signed-out' ? <SignInPanel /> : <AccountSkeleton />}
        </div>
    );
}
