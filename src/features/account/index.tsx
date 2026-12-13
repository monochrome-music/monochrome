import { useAuth } from '@/stores/auth';
import { PageHeader, Skeleton } from '@/ui';
import styles from './Account.module.css';
import { AccountDetails } from './AccountDetails';
import { SignInPanel } from './SignInPanel';

function AccountSkeleton() {
    return (
        <section className={styles.panel} aria-busy="true" aria-label="Loading account">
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
    const status = useAuth((state) => state.status);
    const user = useAuth((state) => state.user);

    return (
        <div className={styles.page}>
            <PageHeader title="Account" />
            {user ? <AccountDetails user={user} /> : status === 'signed-out' ? <SignInPanel /> : <AccountSkeleton />}
        </div>
    );
}
