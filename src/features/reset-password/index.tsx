import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'wouter';
import { openEmailAuth } from '@/features/account/emailAuthStore';
import { PageHeader } from '@/ui';
import styles from './ResetPassword.module.css';
import { ResetPasswordForm } from './ResetPasswordForm';

const LOGIN_DELAY_MS = 2000;

function ResetBody({ token, done, onDone }: { token: string | null; done: boolean; onDone: () => void }) {
    const { t } = useTranslation();
    if (!token) {
        return (
            <p className={clsx(styles.message, styles.error)} role="alert">
                {t('account.resetPassword.invalidLink')}
            </p>
        );
    }
    if (done) {
        return (
            <p className={styles.message} role="status">
                {t('account.resetPassword.success')}
            </p>
        );
    }
    return <ResetPasswordForm token={token} onDone={onDone} />;
}

export default function ResetPasswordPage() {
    const { t } = useTranslation();
    const [params] = useSearchParams();
    const token = params.get('token');
    const [done, setDone] = useState(false);

    useEffect(() => {
        if (!done) return;
        const timer = setTimeout(openEmailAuth, LOGIN_DELAY_MS);
        return () => clearTimeout(timer);
    }, [done]);

    return (
        <div className={styles.page}>
            <PageHeader title={t('account.resetPassword.title')} />
            <ResetBody token={token} done={done} onDone={() => setDone(true)} />
        </div>
    );
}
