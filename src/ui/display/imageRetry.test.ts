import { afterEach, describe, expect, test, vi } from 'vitest';
import { MAX_RETRIES, onWake, retryDelay } from './imageRetry';

afterEach(() => {
    vi.useRealTimers();
});

describe('retryDelay', () => {
    test('waits longer on each retry of a remote cover, then gives up', () => {
        const src = 'https://example.com/cover.jpg';
        expect(retryDelay(src, 0)).toBe(1000);
        expect(retryDelay(src, 1)).toBe(4000);
        expect(retryDelay(src, MAX_RETRIES)).toBeNull();
    });

    test('never retries local images', () => {
        expect(retryDelay('blob:https://monochrome.st/abc', 0)).toBeNull();
        expect(retryDelay('data:image/png;base64,AAAA', 0)).toBeNull();
    });
});

describe('onWake', () => {
    test('notifies on coming back online, at most once per gap', () => {
        vi.useFakeTimers({ now: 1_000_000 });
        const listener = vi.fn();
        const stop = onWake(listener);
        window.dispatchEvent(new Event('online'));
        window.dispatchEvent(new Event('pageshow'));
        expect(listener).toHaveBeenCalledTimes(1);
        vi.setSystemTime(1_000_000 + 21_000);
        document.dispatchEvent(new Event('visibilitychange'));
        expect(listener).toHaveBeenCalledTimes(2);
        stop();
        vi.setSystemTime(1_000_000 + 60_000);
        window.dispatchEvent(new Event('online'));
        expect(listener).toHaveBeenCalledTimes(2);
    });
});
