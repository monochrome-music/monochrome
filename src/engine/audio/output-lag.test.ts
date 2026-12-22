import { afterEach, describe, expect, it, vi } from 'vitest';
import { FULL_LAG_S, isContextFrozen, OutputLag, SETTLED_LAG_S } from './output-lag';
import { detectWebKitGtk } from './platform';

afterEach(() => vi.useRealTimers());

describe('OutputLag', () => {
    it('drains while paused and refills on seek', () => {
        const lag = new OutputLag();
        lag.pause(1000);
        lag.play(1800);
        expect(lag.current).toBeCloseTo(FULL_LAG_S - 0.8);
        lag.pause(5000);
        lag.play(60_000);
        expect(lag.current).toBe(SETTLED_LAG_S);
        lag.play(90_000);
        expect(lag.current).toBe(SETTLED_LAG_S);
        lag.pause(100_000);
        lag.refill();
        expect(lag.current).toBe(FULL_LAG_S);
        lag.play(200_000);
        expect(lag.current).toBe(FULL_LAG_S);
    });
});

describe('isContextFrozen', () => {
    it('flags only a running context whose clock stopped', async () => {
        vi.useFakeTimers();
        const check = async (after: { state: AudioContextState; currentTime: number }, from = 3) => {
            const ctx = { state: 'running' as AudioContextState, currentTime: from };
            const result = isContextFrozen(ctx);
            Object.assign(ctx, after);
            await vi.runAllTimersAsync();
            return result;
        };
        expect(await check({ state: 'running', currentTime: 3 })).toBe(true);
        expect(await check({ state: 'running', currentTime: 4 })).toBe(false);
        expect(await check({ state: 'suspended', currentTime: 3 })).toBe(false);
        expect(await check({ state: 'running', currentTime: 0 }, 0)).toBe(false);
    });
});

describe('detectWebKitGtk', () => {
    const linux = 'Linux x86_64';
    it('matches only the Linux WebKit engine', () => {
        expect(detectWebKitGtk({ platform: linux, userAgent: 'Mozilla/5.0 Firefox/140.0' }, true)).toBe(true);
        expect(
            detectWebKitGtk({ platform: linux, userAgent: 'AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15' }, false)
        ).toBe(true);
        expect(
            detectWebKitGtk({ platform: linux, userAgent: 'AppleWebKit/537.36 Chrome/140 Safari/537.36' }, false)
        ).toBe(false);
        expect(detectWebKitGtk({ platform: linux, userAgent: 'Gecko/20100101 Firefox/140.0' }, false)).toBe(false);
        expect(detectWebKitGtk({ platform: 'Linux armv8l', userAgent: 'Android 15 AppleWebKit' }, true)).toBe(false);
        expect(detectWebKitGtk({ platform: 'MacIntel', userAgent: 'AppleWebKit Safari' }, true)).toBe(false);
        expect(detectWebKitGtk({ platform: 'Win32', userAgent: 'AppleWebKit Chrome Edg' }, false)).toBe(false);
    });
});
