import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { requestPasswordReset } from '@/engine/accounts/email';
import { resetEmailError } from '@/engine/accounts/validation';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { toast } from '@/ui';
import styles from './EmailAuth.module.css';

export function ForgotPasswordLink({ email, onError }: { email: string; onError: (message: string) => void }) {
    const { t } = useTranslation();
    const [pending, setPending] = useState(false);

    const send = async () => {
        if (resetEmailError(email)) return onError(i18n.t('account.email.resetEmailMissing'));
        setPending(true);
        try {
            await requestPasswordReset(email);
            toast.success(i18n.t('account.email.resetSent', { email }));
        } catch (failure) {
            onError(i18n.t('account.email.resetFailed', { error: errorMessage(failure) }));
        } finally {
            setPending(false);
        }
    };

    return (
        <button type="button" className={styles.link} disabled={pending} onClick={() => void send()}>
            {t('account.email.forgot')}
        </button>
    );
}
