import clsx from 'clsx';
import { useId, useState, type FormEvent } from 'react';
import { resetPassword } from '@/engine/accounts/email';
import { MIN_PASSWORD_LENGTH, newPasswordError } from '@/engine/accounts/validation';
import { errorMessage } from '@/lib/error';
import { Button, Field, Input } from '@/ui';
import styles from './ResetPassword.module.css';

export function ResetPasswordForm({ token, onDone }: { token: string; onDone: () => void }) {
    const passwordId = useId();
    const confirmId = useId();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const invalid = newPasswordError(password, confirm);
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
            <Field label="New password" htmlFor={passwordId}>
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
            <Field label="Confirm new password" htmlFor={confirmId}>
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
                Reset password
            </Button>
        </form>
    );
}
