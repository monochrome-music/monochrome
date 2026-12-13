import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { getAuthToken } from './config';
import {
    isUnverified,
    requestPasswordReset,
    resetPassword,
    signInWithEmail,
    signUpWithEmail,
    verifyEmailCode,
} from './email';

const user = { id: 'u1', name: 'ann', email: 'ann@example.com', image: null };

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = vi.fn<typeof fetch>();

const lastRequest = async () => {
    const [input, init] = fetchMock.mock.calls.at(-1) ?? [];
    const request = new Request(input as RequestInfo, init);
    return { url: request.url, method: request.method, body: (await request.json()) as unknown };
};

beforeAll(() => {
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    fetchMock.mockReset();
    localStorage.clear();
});

afterAll(() => {
    vi.unstubAllGlobals();
});

describe('signInWithEmail', () => {
    test('posts credentials and stores the session token', async () => {
        fetchMock.mockImplementation(async () => json({ token: 'tok', user }));
        const session = await signInWithEmail('ann@example.com', 'hunter22');
        expect(await lastRequest()).toEqual({
            url: 'https://api.monochrome.st/api/auth/sign-in/email',
            method: 'POST',
            body: { email: 'ann@example.com', password: 'hunter22' },
        });
        expect(session.user).toEqual(user);
        expect(getAuthToken()).toBe('tok');
    });

    test('surfaces the server error message', async () => {
        fetchMock.mockImplementation(async () => json({ message: 'Invalid email or password' }, 401));
        await expect(signInWithEmail('ann@example.com', 'wrong')).rejects.toThrow('Invalid email or password');
        expect(getAuthToken()).toBe('');
    });
});

describe('signUpWithEmail', () => {
    test('derives the name from the email', async () => {
        fetchMock.mockImplementation(async () => json({ token: 'tok', user }));
        await signUpWithEmail('ann@example.com', 'hunter22');
        expect(await lastRequest()).toEqual({
            url: 'https://api.monochrome.st/api/auth/sign-up/email',
            method: 'POST',
            body: { email: 'ann@example.com', password: 'hunter22', name: 'ann' },
        });
    });
});

describe('email verification', () => {
    test('flags unverified accounts so the UI can ask for a code', async () => {
        fetchMock.mockImplementation(async () =>
            json({ message: 'Verify your email to continue.', code: 'EMAIL_NOT_VERIFIED' }, 403)
        );
        const failure = await signInWithEmail('ann@example.com', 'hunter22').catch((error: unknown) => error);
        expect(isUnverified(failure)).toBe(true);
        expect(getAuthToken()).toBe('');
    });

    test('exchanges the code for a session', async () => {
        fetchMock.mockImplementation(async () => json({ token: 'tok', user }));
        const session = await verifyEmailCode('ann@example.com', 'hunter22', '123456');
        expect(await lastRequest()).toEqual({
            url: 'https://api.monochrome.st/api/auth/email-otp/verify-email',
            method: 'POST',
            body: { email: 'ann@example.com', password: 'hunter22', otp: '123456' },
        });
        expect(session.user).toEqual(user);
        expect(getAuthToken()).toBe('tok');
    });

    test('surfaces a wrong code', async () => {
        fetchMock.mockImplementation(async () =>
            json({ message: 'That code is wrong or expired', code: 'INVALID_OTP' }, 400)
        );
        await expect(verifyEmailCode('ann@example.com', 'hunter22', '000000')).rejects.toThrow(
            'That code is wrong or expired'
        );
    });
});

describe('password reset', () => {
    test('requests a reset email pointing back to the reset page', async () => {
        fetchMock.mockImplementation(async () => json({ status: true }));
        await requestPasswordReset('ann@example.com');
        expect(await lastRequest()).toEqual({
            url: 'https://api.monochrome.st/api/auth/request-password-reset',
            method: 'POST',
            body: { email: 'ann@example.com', redirectTo: `${window.location.origin}/reset-password` },
        });
    });

    test('submits the new password with the token', async () => {
        fetchMock.mockImplementation(async () => json({ status: true }));
        await resetPassword('reset-token', 'newpassword');
        expect(await lastRequest()).toEqual({
            url: 'https://api.monochrome.st/api/auth/reset-password',
            method: 'POST',
            body: { newPassword: 'newpassword', token: 'reset-token' },
        });
    });

    test('rejects with the server message', async () => {
        fetchMock.mockImplementation(async () => json({ message: 'Invalid token' }, 400));
        await expect(resetPassword('bad', 'newpassword')).rejects.toThrow('Invalid token');
    });
});
