import { beforeEach, describe, expect, it } from 'vitest';
import { setSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';
import { countPlayForDonationPrompt } from './prompt';

const playTimes = (times: number): boolean[] => Array.from({ length: times }, () => countPlayForDonationPrompt());

describe('donation prompt counter', () => {
    beforeEach(() => localStorage.clear());

    it('fires on every tenth play', () => {
        const results = playTimes(20);
        expect(results.filter(Boolean)).toHaveLength(2);
        expect(results[9]).toBe(true);
        expect(results[19]).toBe(true);
    });

    it('resumes from the stored count', () => {
        localStorage.setItem('donation-prompt-play-count', '8');
        expect(playTimes(2)).toEqual([false, true]);
    });

    it('stays quiet when prompts are off', () => {
        setSetting(SETTINGS.donationPrompts, false);
        expect(playTimes(12).some(Boolean)).toBe(false);
        expect(localStorage.getItem('donation-prompt-play-count')).toBeNull();
    });
});
