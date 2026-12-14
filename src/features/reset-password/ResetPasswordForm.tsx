import clsx from 'clsx';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { resetPassword } from '@/engine/accounts/email';
import { MIN_PASSWORD_LENGTH } from '@/engine/accounts/validation';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { Button, Field, Input } from '@/ui';
import styles from './ResetPassword.module.css';

const passwordError = (password: string, confirm: string): string | null => {
    if (password.length < MIN_PASSWORD_LENGTH)
        return i18n.t('account.resetPassword.tooShort', { count: MIN_PASSWORD_LENGTH });
    return password === confirm ? null : i18n.t('account.resetPassword.mismatch');
};

export function ResetPasswordForm({ token, onDone }: { token: string; onDone: () => void }) {
    const { t } = useTranslation();
    const passwordId = useId();
    const confirmId = useId();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const invalid = passwordError(password, confirm);
        if (invalid) return setError(invalid);
        setError(null);
        setPending(true);
        try {
            await resetPassword(token, password);
            onDone();
        } catch (failure) {
            setError(errorMessage(failure));
            setPending(false);
        }
    };

    return (
        <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
            <Field label={t('account.resetPassword.newPassword')} htmlFor={passwordId}>
                <Input
                    id={passwordId}
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    autoFocus
                />
            </Field>
            <Field label={t('account.resetPassword.confirmPassword')} htmlFor={confirmId}>
                <Input
                    id={confirmId}
                    type="password"
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    minLength={MIN_PASSWORD_LENGTH}
                    autoComplete="new-password"
                />
            </Field>
            {error && (
                <p className={clsx(styles.message, styles.error)} role="alert">
                    {error}
                </p>
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth loading={pending}>
                {t('account.resetPassword.submit')}
            </Button>
        </form>
    );
}
