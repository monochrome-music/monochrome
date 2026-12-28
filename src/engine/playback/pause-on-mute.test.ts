import { beforeEach, describe, expect, test } from 'vitest';
import { PauseOnMute } from './pause-on-mute';

describe('pause on mute', () => {
    let silent: boolean;
    let paused: boolean;
    let enabled: boolean;
    let control: PauseOnMute;
    const set = (value: boolean) => {
        silent = value;
        control.sync();
    };

    beforeEach(() => {
        silent = false;
        paused = false;
        enabled = true;
        control = new PauseOnMute(
            {
                isSilent: () => silent,
                isPaused: () => paused,
                pause: () => (paused = true),
                resume: () => (paused = false),
            },
            () => enabled
        );
    });

    test('pauses when silenced and resumes when audible', () => {
        set(true);
        expect(paused).toBe(true);
        set(false);
        expect(paused).toBe(false);
    });

    test('does nothing when the setting is off', () => {
        enabled = false;
        set(true);
        expect(paused).toBe(false);
    });

    test('does not start a track the listener paused', () => {
        paused = true;
        set(true);
        set(false);
        expect(paused).toBe(true);
    });

    test('pressing play while muted keeps playing', () => {
        set(true);
        paused = false;
        control.onPlay();
        expect(paused).toBe(false);
        paused = true;
        set(false);
        expect(paused).toBe(true);
    });

    test('a late play event from before the mute does not cancel the resume', () => {
        set(true);
        control.onPlay();
        set(false);
        expect(paused).toBe(false);
    });

    test('stays paused after the sleep timer ends', () => {
        set(true);
        control.forget();
        set(false);
        expect(paused).toBe(true);
    });
});
