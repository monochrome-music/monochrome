import { useState } from 'react';
import { requestPasswordReset } from '@/engine/accounts/email';
import { resetEmailError } from '@/engine/accounts/validation';
import { errorMessage } from '@/lib/error';
import { toast } from '@/ui';
import styles from './EmailAuth.module.css';

export function ForgotPasswordLink({ email, onError }: { email: string; onError: (message: string) => void }) {
    const [pending, setPending] = useState(false);

    const send = async () => {
        const invalid = resetEmailError(email);
        if (invalid) return onError(invalid);
        setPending(true);
        try {
            await requestPasswordReset(email);
            toast.success(`Password reset email sent to ${email}`);
        } catch (failure) {
            onError(`Failed to send reset email: ${errorMessage(failure)}`);
        } finally {
            setPending(false);
        }
    };

    return (
        <button type="button" className={styles.link} disabled={pending} onClick={() => void send()}>
            Forgot?
        </button>
    );
}
