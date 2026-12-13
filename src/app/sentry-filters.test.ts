import type { ErrorEvent } from '@sentry/browser';
import { describe, expect, it } from 'vitest';
import { isInjectionNoise } from './sentry-filters';

const errorEvent = (value: string, filenames: string[] = []): ErrorEvent => ({
    type: undefined,
    exception: { values: [{ value, stacktrace: { frames: filenames.map((filename) => ({ filename })) } }] },
});

describe('isInjectionNoise', () => {
    it('drops errors thrown from a foreign origin', () => {
        expect(isInjectionNoise(errorEvent('boom', ['https://evil.example/inject.js']))).toBe(true);
    });

    it('keeps errors thrown from our own bundle', () => {
        expect(isInjectionNoise(errorEvent('boom', [`${location.origin}/assets/index.js`, '/assets/a.js']))).toBe(
            false
        );
        expect(isInjectionNoise(errorEvent('boom', ['https://app.edideaur.works/main.js']))).toBe(false);
    });

    it('drops errors matching known injection signatures', () => {
        expect(isInjectionNoise(errorEvent('scramjet failed to load'))).toBe(true);
        expect(isInjectionNoise({ type: undefined, message: 'TypeError: dead object' })).toBe(true);
    });
});
