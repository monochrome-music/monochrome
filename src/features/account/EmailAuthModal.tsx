import { useEffect, useId, useState, type FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { isUnverified } from '@/engine/accounts/email';
import { credentialsError } from '@/engine/accounts/validation';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { Button, Field, Input, Modal } from '@/ui';
import styles from './EmailAuth.module.css';
import { closeEmailAuth } from './emailAuthStore';
import { ForgotPasswordLink } from './ForgotPasswordLink';

type Mode = 'sign-in' | 'sign-up';

const COPY: Record<Mode, { title: MessageKey; submit: MessageKey; prompt: MessageKey; other: MessageKey }> = {
    'sign-in': {
        title: 'account.email.signIn.title',
        submit: 'common.actions.signIn',
        prompt: 'account.email.signIn.prompt',
        other: 'account.email.signIn.other',
    },
    'sign-up': {
        title: 'account.email.signUp.title',
        submit: 'account.email.signUp.submit',
        prompt: 'account.email.signUp.prompt',
        other: 'common.actions.signIn',
    },
};

const SEPARATOR = ' · ';
const PASSWORD_MASK = '••••••••';

const RESEND_SECONDS = 60;

function useEmailAuthForm() {
    const [mode, setMode] = useState<Mode>('sign-in');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [verifying, setVerifying] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (credentialsError(email, password)) return setError(i18n.t('account.email.missingCredentials'));
        setError(null);
        setPending(true);
        try {
            const auth = useAuth.getState();
            await (mode === 'sign-in' ? auth.signInWithEmail : auth.signUpWithEmail)(email.trim(), password);
            closeEmailAuth();
        } catch (failure) {
            if (isUnverified(failure)) setVerifying(true);
            else setError(errorMessage(failure));
            setPending(false);
        }
    };

    const switchMode = () => {
        setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
        setError(null);
    };

    return {
        mode,
        email,
        setEmail,
        password,
        setPassword,
        error,
        setError,
        pending,
        submit,
        switchMode,
        verifying,
        stopVerifying: () => setVerifying(false),
    };
}

function useCountdown() {
    const [left, setLeft] = useState(RESEND_SECONDS);
    useEffect(() => {
        if (left <= 0) return;
        const timer = setTimeout(() => setLeft(left - 1), 1000);
        return () => clearTimeout(timer);
    }, [left]);
    return { left, restart: () => setLeft(RESEND_SECONDS) };
}

function VerifyEmailForm({ email, password, onBack }: { email: string; password: string; onBack: () => void }) {
    const { t } = useTranslation();
    const codeId = useId();
    const [code, setCode] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const countdown = useCountdown();

    const verify = async (value: string) => {
        if (value.length !== 6) return setError(i18n.t('account.email.verify.codeRequired'));
        setError(null);
        setPending(true);
        try {
            await useAuth.getState().verifyEmail(email.trim(), password, value);
            closeEmailAuth();
        } catch (failure) {
            setError(errorMessage(failure));
            setPending(false);
        }
    };

    const resend = async () => {
        setError(null);
        try {
            await useAuth.getState().signInWithEmail(email.trim(), password);
            closeEmailAuth();
        } catch (failure) {
            if (isUnverified(failure)) countdown.restart();
            else setError(errorMessage(failure));
        }
    };

    const onCode = (raw: string) => {
        const digits = raw.replace(/\D/g, '').slice(0, 6);
        setCode(digits);
        if (digits.length === 6 && !pending) void verify(digits);
    };

    return (
        <form
            className={styles.form}
            onSubmit={(event) => {
                event.preventDefault();
                void verify(code);
            }}
            noValidate
        >
            <p className={styles.lead}>
                <Trans
                    i18nKey="account.email.verify.lead"
                    values={{ email: email.trim() }}
                    components={{ strong: <strong /> }}
                />
            </p>
            <Field label={t('account.email.verify.code')} htmlFor={codeId}>
                <Input
                    id={codeId}
                    className={styles.code}
                    value={code}
                    onChange={(event) => onCode(event.target.value)}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="000000"
                    maxLength={6}
                    autoFocus
                />
            </Field>
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth loading={pending}>
                {t('account.email.verify.submit')}
            </Button>
            <p className={styles.alt}>
                <button
                    type="button"
                    className={styles.link}
                    onClick={() => void resend()}
                    disabled={countdown.left > 0}
                >
                    {countdown.left > 0
                        ? t('account.email.verify.resendIn', { count: countdown.left })
                        : t('account.email.verify.resend')}
                </button>
                {SEPARATOR}
                <button type="button" className={styles.link} onClick={onBack}>
                    {t('common.actions.back')}
                </button>
            </p>
        </form>
    );
}

export function EmailAuthModal() {
    const { t } = useTranslation();
    const emailId = useId();
    const passwordId = useId();
    const form = useEmailAuthForm();
    const copy = COPY[form.mode];

    if (form.verifying) {
        return (
            <Modal
                open
                onClose={closeEmailAuth}
                size="sm"
                title={t('account.email.verify.title')}
                description={t('account.email.verify.description')}
            >
                <VerifyEmailForm email={form.email} password={form.password} onBack={form.stopVerifying} />
            </Modal>
        );
    }

    return (
        <Modal open onClose={closeEmailAuth} size="sm" title={t(copy.title)}>
            <form className={styles.form} onSubmit={(event) => void form.submit(event)} noValidate>
                <Field label={t('account.email.email')} htmlFor={emailId}>
                    <Input
                        id={emailId}
                        type="email"
                        value={form.email}
                        onChange={(event) => form.setEmail(event.target.value)}
                        placeholder={t('account.email.emailPlaceholder')}
                        autoComplete="email"
                        data-autofocus
                    />
                </Field>
                <Field
                    label={t('account.email.password')}
                    htmlFor={passwordId}
                    aside={form.mode === 'sign-in' && <ForgotPasswordLink email={form.email} onError={form.setError} />}
                >
                    <Input
                        id={passwordId}
                        type="password"
                        value={form.password}
                        onChange={(event) => form.setPassword(event.target.value)}
                        placeholder={PASSWORD_MASK}
                        autoComplete={form.mode === 'sign-in' ? 'current-password' : 'new-password'}
                    />
                </Field>
                {form.error && (
                    <p className={styles.error} role="alert">
                        {form.error}
                    </p>
                )}
                <Button type="submit" variant="primary" size="lg" fullWidth loading={form.pending}>
                    {t(copy.submit)}
                </Button>
                <p className={styles.alt}>
                    {t(copy.prompt)}{' '}
                    <button type="button" className={styles.link} onClick={form.switchMode}>
                        {t(copy.other)}
                    </button>
                </p>
            </form>
        </Modal>
    );
}
