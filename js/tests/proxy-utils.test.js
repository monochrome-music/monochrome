import { describe, expect, test } from 'vitest';
import { getProxyUrl } from '../proxy-utils.js';

describe('proxy-utils', () => {
    test('returns audio URLs unchanged', () => {
        const url = 'https://sp-pr-fa.audio.tidal.com/mediatracks/abc/1.mp4?token=a/b+c==';
        expect(getProxyUrl(url)).toBe(url);
    });

    test('returns external and catalog URLs unchanged', () => {
        expect(getProxyUrl('https://apiv2.monochrome.st/default/track/1')).toBe(
            'https://apiv2.monochrome.st/default/track/1'
        );
        expect(getProxyUrl('https://cdn.example.com/audio/1.mp4')).toBe('https://cdn.example.com/audio/1.mp4');
    });
});
