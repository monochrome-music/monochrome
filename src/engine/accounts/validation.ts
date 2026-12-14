import { i18n } from '@/i18n';

export const MIN_PASSWORD_LENGTH = 8;

export const credentialsError = (email: string, password: string): string | null =>
    email && password ? null : i18n.t('engine.account.validation.credentials');

export const resetEmailError = (email: string): string | null =>
    email ? null : i18n.t('engine.account.validation.resetEmail');

export const newPasswordError = (password: string, confirm: string): string | null => {
    if (password.length < MIN_PASSWORD_LENGTH)
        return i18n.t('engine.account.validation.passwordLength', { count: MIN_PASSWORD_LENGTH });
    return password === confirm ? null : i18n.t('engine.account.validation.passwordMismatch');
};
