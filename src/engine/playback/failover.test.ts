import { describe, expect, test } from 'vitest';
import {
    decideMidPlayRecovery,
    failureKey,
    isDuplicateUnavailable,
    isRetryableMediaError,
    MAX_LISTEN_ATTEMPT,
    MID_PLAY_RETRIES,
    MID_PLAY_WINDOW_MS,
    nextListenAttempt,
    SESSION_RENEW_INTERVAL_MS,
    shouldRenewSession,
    UNAVAILABLE_DEDUPE_MS,
} from './failover';

describe('mid-play recovery', () => {
    test('does not retry failures at the very start of a track', () => {
        expect(decideMidPlayRecovery(null, 't', 0.5, 0).retry).toBe(false);
    });

    test('retries with exponential backoff up to the limit', () => {
        let state = null;
        const delays: number[] = [];
        for (let i = 0; i < MID_PLAY_RETRIES; i++) {
            const decision = decideMidPlayRecovery(state, 't', 30 + i, 1000 * i);
            expect(decision.retry).toBe(true);
            if (decision.retry) delays.push(decision.delayMs);
            state = decision.state;
        }
        expect(delays).toEqual([750, 1500, 3000]);
        const final = decideMidPlayRecovery(state, 't', 40, 5000);
        expect(final).toEqual({ retry: false, state: null });
    });

    test('remembers the last good position when the element reports zero', () => {
        const first = decideMidPlayRecovery(null, 't', 61, 0);
        const second = decideMidPlayRecovery(first.state, 't', 0, 100);
        expect(second.retry && second.state.pos).toBe(61);
    });

    test('starts over for a new track or after the window', () => {
        const first = decideMidPlayRecovery(null, 't', 20, 0);
        const other = decideMidPlayRecovery(first.state, 'u', 20, 10);
        expect(other.retry && other.state.count).toBe(1);
        const later = decideMidPlayRecovery(first.state, 't', 20, MID_PLAY_WINDOW_MS + 1);
        expect(later.retry && later.state.count).toBe(1);
    });
});

describe('source failover', () => {
    test('advances the listen attempt until the maximum', () => {
        expect(nextListenAttempt(0)).toBe(1);
        expect(nextListenAttempt(MAX_LISTEN_ATTEMPT - 1)).toBe(MAX_LISTEN_ATTEMPT);
        expect(nextListenAttempt(MAX_LISTEN_ATTEMPT)).toBeNull();
        expect(nextListenAttempt(null)).toBeNull();
    });

    test('retries only network and unsupported-source errors', () => {
        expect(isRetryableMediaError(2)).toBe(true);
        expect(isRetryableMediaError(4)).toBe(true);
        expect(isRetryableMediaError(3)).toBe(false);
        expect(isRetryableMediaError(undefined)).toBe(false);
    });

    test('keys failures by listen id, then source, then track', () => {
        expect(failureKey('l1', 'src', 't')).toBe('l1');
        expect(failureKey(null, 'src', 't')).toBe('src');
        expect(failureKey(null, '', 't')).toBe('t');
    });

    test('renews the session at most once per interval', () => {
        expect(shouldRenewSession(0, SESSION_RENEW_INTERVAL_MS + 1)).toBe(true);
        expect(shouldRenewSession(1000, 1000 + SESSION_RENEW_INTERVAL_MS)).toBe(false);
    });

    test('dedupes unavailable notices per track', () => {
        const last = { id: 't', at: 0 };
        expect(isDuplicateUnavailable(last, 't', UNAVAILABLE_DEDUPE_MS - 1)).toBe(true);
        expect(isDuplicateUnavailable(last, 't', UNAVAILABLE_DEDUPE_MS)).toBe(false);
        expect(isDuplicateUnavailable(last, 'u', 1)).toBe(false);
        expect(isDuplicateUnavailable(null, 't', 1)).toBe(false);
    });
});
