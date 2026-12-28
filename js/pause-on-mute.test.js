import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { PauseOnMute } from './pause-on-mute.js';
import { pauseOnMuteSettings } from './storage.js';

function media() {
    const el = new EventTarget();
    let muted = false;
    Object.defineProperty(el, 'muted', {
        get: () => muted,
        set: (v) => {
            if (muted === v) return;
            muted = v;
            el.dispatchEvent(new Event('volumechange'));
        },
    });
    el.paused = true;
    el.play = vi.fn(async () => {
        el.paused = false;
        el.dispatchEvent(new Event('play'));
    });
    el.pause = vi.fn(() => {
        el.paused = true;
        el.dispatchEvent(new Event('pause'));
    });
    return el;
}

describe('pause on mute', () => {
    let player, audio;

    beforeEach(async () => {
        localStorage.clear();
        audio = media();
        player = {
            audioElements: [audio],
            activeElement: audio,
            video: null,
            userVolume: 0.7,
            saveQueueState: vi.fn(async () => {}),
            safePlay: (el) => el.play(),
            setVolume(v) {
                this.userVolume = v;
                this.mute.sync();
            },
        };
        player.mute = new PauseOnMute(player);
        await audio.play();
    });

    afterEach(() => localStorage.clear());

    test('is off by default', () => {
        expect(pauseOnMuteSettings.isEnabled()).toBe(false);
        audio.muted = true;
        player.setVolume(0);
        expect(audio.paused).toBe(false);
    });

    test('mute pauses and unmute resumes', () => {
        pauseOnMuteSettings.setEnabled(true);
        audio.muted = true;
        expect(audio.paused).toBe(true);
        audio.muted = false;
        expect(audio.paused).toBe(false);
    });

    test('zero volume pauses and raising it resumes', () => {
        pauseOnMuteSettings.setEnabled(true);
        player.setVolume(0);
        expect(audio.paused).toBe(true);
        player.setVolume(0.3);
        expect(audio.paused).toBe(false);
    });

    test('stays paused until both mute and zero volume are gone', () => {
        pauseOnMuteSettings.setEnabled(true);
        player.setVolume(0);
        audio.muted = true;
        player.setVolume(0.5);
        expect(audio.paused).toBe(true);
        audio.muted = false;
        expect(audio.paused).toBe(false);
    });

    test('does not resume something the user paused', () => {
        pauseOnMuteSettings.setEnabled(true);
        audio.pause();
        audio.muted = true;
        audio.muted = false;
        expect(audio.paused).toBe(true);
    });

    test('pressing play while muted keeps playing', async () => {
        pauseOnMuteSettings.setEnabled(true);
        audio.muted = true;
        await audio.play();
        player.setVolume(0.4);
        expect(audio.paused).toBe(false);
        audio.pause();
        audio.muted = false;
        expect(audio.paused).toBe(true);
    });
});
