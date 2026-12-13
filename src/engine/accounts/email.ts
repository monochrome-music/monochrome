import { authClient } from './client';
import { AuthError, toUser, type AuthSession, type RawUser } from './auth';
import { setAuthToken } from './config';

interface EmailAuthResult {
    data: { token?: string | null; user?: RawUser } | null;
    error: { message?: string } | null;
}

const toSession = ({ data, error }: EmailAuthResult, fallback: string): AuthSession => {
    if (error) throw new AuthError(error.message || fallback);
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

export const requestPasswordReset = async (email: string): Promise<void> => {
    const { error } = await authClient().requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new AuthError(error.message || 'Could not send reset email');
};

export const resetPassword = async (token: string, newPassword: string): Promise<void> => {
    const { error } = await authClient().resetPassword({ newPassword, token });
    if (error) throw new AuthError(error.message || 'Could not reset password');
};
