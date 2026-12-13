import { describe, expect, test } from 'vitest';
import { credentialsError, newPasswordError, resetEmailError } from './validation';

describe('credentialsError', () => {
    test('requires both fields', () => {
        expect(credentialsError('', 'secret')).toBe('Please enter both email and password.');
        expect(credentialsError('a@b.c', '')).toBe('Please enter both email and password.');
        expect(credentialsError('a@b.c', 'secret')).toBeNull();
    });
});

describe('resetEmailError', () => {
    test('requires an email', () => {
        expect(resetEmailError('')).toBe('Please enter your email address to reset your password.');
        expect(resetEmailError('a@b.c')).toBeNull();
    });
});

describe('newPasswordError', () => {
    test('enforces the minimum length', () => {
        expect(newPasswordError('short', 'short')).toBe('Password must be at least 8 characters.');
    });

    test('requires matching passwords', () => {
        expect(newPasswordError('longenough', 'different1')).toBe('Passwords do not match.');
        expect(newPasswordError('longenough', 'longenough')).toBeNull();
    });
});
