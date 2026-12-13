import { useId, useState, type FormEvent } from 'react';
import { credentialsError } from '@/engine/accounts/validation';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { Button, Field, Input, Modal } from '@/ui';
import styles from './EmailAuth.module.css';
import { closeEmailAuth } from './emailAuthStore';
import { ForgotPasswordLink } from './ForgotPasswordLink';

type Mode = 'sign-in' | 'sign-up';

const COPY = {
    'sign-in': { title: 'Sign in with email', submit: 'Sign in', prompt: 'No account?', other: 'Create one' },
    'sign-up': { title: 'Create an account', submit: 'Create account', prompt: 'Have an account?', other: 'Sign in' },
} as const;

function useEmailAuthForm() {
    const [mode, setMode] = useState<Mode>('sign-in');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const invalid = credentialsError(email, password);
        if (invalid) return setError(invalid);
        setError(null);
        setPending(true);
        try {
            const auth = useAuth.getState();
            await (mode === 'sign-in' ? auth.signInWithEmail : auth.signUpWithEmail)(email, password);
            closeEmailAuth();
        } catch (failure) {
            setError(errorMessage(failure));
            setPending(false);
        }
    };

    const switchMode = () => {
        setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
        setError(null);
    };

    return { mode, email, setEmail, password, setPassword, error, setError, pending, submit, switchMode };
}

export function EmailAuthModal() {
    const emailId = useId();
    const passwordId = useId();
    const form = useEmailAuthForm();
    const copy = COPY[form.mode];

    return (
        <Modal
            open
            onClose={closeEmailAuth}
            size="sm"
            title={copy.title}
            description="Sync your library, playlists and settings across devices."
        >
            <form className={styles.form} onSubmit={(event) => void form.submit(event)} noValidate>
                <Field label="Email" htmlFor={emailId}>
                    <Input
                        id={emailId}
                        type="email"
                        value={form.email}
                        onChange={(event) => form.setEmail(event.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        data-autofocus
                    />
                </Field>
                <Field
                    label="Password"
                    htmlFor={passwordId}
                    aside={form.mode === 'sign-in' && <ForgotPasswordLink email={form.email} onError={form.setError} />}
                >
                    <Input
                        id={passwordId}
                        type="password"
                        value={form.password}
                        onChange={(event) => form.setPassword(event.target.value)}
                        placeholder="••••••••"
                        autoComplete={form.mode === 'sign-in' ? 'current-password' : 'new-password'}
                    />
                </Field>
                {form.error && (
                    <p className={styles.error} role="alert">
                        {form.error}
                    </p>
                )}
                <Button type="submit" variant="primary" size="lg" fullWidth loading={form.pending}>
                    {copy.submit}
                </Button>
                <p className={styles.alt}>
                    {copy.prompt}{' '}
                    <button type="button" className={styles.link} onClick={form.switchMode}>
                        {copy.other}
                    </button>
                </p>
            </form>
        </Modal>
    );
}
