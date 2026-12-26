import { describe, expect, it } from 'vitest';
import { listenStream } from '../source-picker.js';

describe('listenStream', () => {
    it('names the failed source and the attempt on a retry', () => {
        const url = new URL(listenStream('123456789012345678', 'LOSSLESS', { attempt: 2, failed: 'newapi' }).sourceUrl);
        expect(url.searchParams.get('n')).toBe('2');
        expect(url.searchParams.get('failed')).toBe('newapi');
    });

    it('can name a failed source without raising the attempt', () => {
        const url = new URL(listenStream('123456789012345678', 'LOSSLESS', { failed: 'fallback2' }).sourceUrl);
        expect(url.searchParams.has('n')).toBe(false);
        expect(url.searchParams.get('failed')).toBe('fallback2');
    });

    it('leaves both out on the first try', () => {
        const url = new URL(listenStream('123456789012345678', 'LOSSLESS').sourceUrl);
        expect(url.searchParams.has('n')).toBe(false);
        expect(url.searchParams.has('failed')).toBe(false);
    });
});
