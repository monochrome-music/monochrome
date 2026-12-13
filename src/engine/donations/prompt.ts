import { getSetting } from '../storage/settings';
import { SETTINGS } from '../storage/settings-schema';

const PROMPT_EVERY = 10;
const PLAY_COUNT_KEY = 'donation-prompt-play-count';

const readCount = (): number => {
    try {
        return parseInt(localStorage.getItem(PLAY_COUNT_KEY) ?? '', 10) || 0;
    } catch {
        return 0;
    }
};

export const countPlayForDonationPrompt = (): boolean => {
    if (!getSetting(SETTINGS.donationPrompts)) return false;
    const count = readCount() + 1;
    const due = count >= PROMPT_EVERY;
    try {
        localStorage.setItem(PLAY_COUNT_KEY, String(due ? 0 : count));
    } catch {
        return due;
    }
    return due;
};
