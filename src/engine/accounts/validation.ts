export const MIN_PASSWORD_LENGTH = 8;

export const credentialsError = (email: string, password: string): string | null =>
    email && password ? null : 'Please enter both email and password.';

export const resetEmailError = (email: string): string | null =>
    email ? null : 'Please enter your email address to reset your password.';

export const newPasswordError = (password: string, confirm: string): string | null => {
    if (password.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    return password === confirm ? null : 'Passwords do not match.';
};
