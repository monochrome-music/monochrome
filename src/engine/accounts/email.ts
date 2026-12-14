import { i18n } from '@/i18n';
import { authClient } from './client';
import { AuthError, toUser, type AuthSession, type RawUser } from './auth';
import { setAuthToken } from './config';

interface EmailAuthResult {
    data: { token?: string | null; user?: RawUser } | null;
    error: { message?: string; code?: string } | null;
}

const toSession = ({ data, error }: EmailAuthResult, fallback: string): AuthSession => {
    if (error) throw new AuthError(error.message || fallback, error.code);
    const user = toUser(data?.user);
    if (!user) throw new AuthError(fallback);
    setAuthToken(data?.token);
    return { user };
};

export const signInWithEmail = async (email: string, password: string): Promise<AuthSession> =>
    toSession(await authClient().signIn.email({ email, password }), 'Sign-in failed');

export const signUpWithEmail = async (email: string, password: string): Promise<AuthSession> =>
    toSession(
        await authClient().signUp.email({ email, password, name: email.split('@')[0] ?? email }),
        'Sign-up failed'
    );

export const isUnverified = (error: unknown): boolean =>
    error instanceof AuthError && error.code === 'EMAIL_NOT_VERIFIED';

export const verifyEmailCode = async (email: string, password: string, otp: string): Promise<AuthSession> =>
    toSession(
        await authClient().$fetch<EmailAuthResult['data']>('/email-otp/verify-email', {
            method: 'POST',
            body: { email, password, otp },
        }),
        i18n.t('engine.account.errors.verification')
    );

export const requestPasswordReset = async (email: string): Promise<void> => {
    const { error } = await authClient().requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new AuthError(error.message || i18n.t('engine.account.errors.resetEmail'));
};

export const resetPassword = async (token: string, newPassword: string): Promise<void> => {
    const { error } = await authClient().resetPassword({ newPassword, token });
    if (error) throw new AuthError(error.message || i18n.t('engine.account.errors.resetPassword'));
};
