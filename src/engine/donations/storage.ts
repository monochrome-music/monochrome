import { readJson, readString, writeJson } from '../storage/local';
import type { Donation } from './types';

const PENDING_KEY = 'monochrome-pending-donation';
const HISTORY_KEY = 'monochrome-donations';
const REMIND_KEY = 'monochrome-donate-reminder';
const REMIND_PROMPTED_KEY = 'monochrome-donate-reminder-prompted';
const HISTORY_LIMIT = 10;
const PROMPTED_LIMIT = 50;

interface PastDonation {
    id: string;
    coin: string;
    created: string;
}

export const readHistory = (): PastDonation[] => {
    const list = readJson<unknown>(HISTORY_KEY, []);
    return Array.isArray(list)
        ? list.filter((entry): entry is PastDonation => typeof (entry as PastDonation | null)?.id === 'string')
        : [];
};

export const rememberDonation = (donation: Donation): void => {
    const rest = readHistory().filter((entry) => entry.id !== donation.id);
    const entry = { id: donation.id, coin: donation.coin, created: donation.created };
    writeJson(HISTORY_KEY, [entry, ...rest].slice(0, HISTORY_LIMIT));
};

export const forgetDonation = (id: string): void => {
    writeJson(
        HISTORY_KEY,
        readHistory().filter((entry) => entry.id !== id)
    );
};

export const readPending = (): string | null => readString(PENDING_KEY);

export const writePending = (id: string | null): void => {
    if (id) localStorage.setItem(PENDING_KEY, id);
    else localStorage.removeItem(PENDING_KEY);
};

export const readReminderContact = (): string => readString(REMIND_KEY) ?? '';

export const writeReminderContact = (contact: string): void => localStorage.setItem(REMIND_KEY, contact);

export const claimReminderPrompt = (id: string): boolean => {
    if (readReminderContact()) return false;
    const seen = readJson<unknown>(REMIND_PROMPTED_KEY, []);
    const list = Array.isArray(seen) ? seen.filter((entry): entry is string => typeof entry === 'string') : [];
    if (list.includes(id)) return false;
    writeJson(REMIND_PROMPTED_KEY, [...list, id].slice(-PROMPTED_LIMIT));
    return true;
};
