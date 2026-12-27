import { describe, expect, it } from 'vitest';
import { shieldedAudioUrl } from './direct-audio';

const through = (url: string) => `https://api.jukebox.work/v2/media?u=${encodeURIComponent(url)}`;

describe('shieldedAudioUrl', () => {
    it('sends outside hosts through our servers', () => {
        for (const url of ['https://a.example/x.mp3', 'http://a.example/x.mp3?y=1&z=2'])
            expect(shieldedAudioUrl(url)).toBe(through(url));
        expect(shieldedAudioUrl('HTTPS://A.example/x.mp3')).toBe(through('https://a.example/x.mp3'));
        expect(shieldedAudioUrl(' //a.example/x.mp3')).toBe(through('https://a.example/x.mp3'));
        expect(shieldedAudioUrl('https://api.jukebox.work.a.example/x.mp3')).toBe(
            through('https://api.jukebox.work.a.example/x.mp3')
        );
    });

    it('leaves our own and local links alone', () => {
        for (const url of ['https://api.jukebox.work/podcasts/listen/a1', through('https://a.example/x.mp3')])
            expect(shieldedAudioUrl(url)).toBe(url);
        expect(shieldedAudioUrl('blob:https://monochrome.st/1')).toBe('blob:https://monochrome.st/1');
    });
});
