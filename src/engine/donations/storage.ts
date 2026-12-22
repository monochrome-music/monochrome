import { readJson, readString, writeJson } from '../storage/local';
import type { Donation } from './types';

const HISTORY_KEY = 'monochrome-donations';
const REMIND_KEY = 'monochrome-donate-reminder';
const HISTORY_LIMIT = 10;

interface PastDonation {
    id: string;
    coin: string;
    created: string;
    send?: number;
}

export const readHistory = (): PastDonation[] => {
    const list = readJson<unknown>(HISTORY_KEY, []);
    return Array.isArray(list)
        ? list.filter((entry): entry is PastDonation => typeof (entry as PastDonation | null)?.id === 'string')
        : [];
};

export const rememberDonation = (donation: Donation): void => {
    const rest = readHistory().filter((entry) => entry.id !== donation.id);
    const send = donation.send ?? readHistory().find((entry) => entry.id === donation.id)?.send;
    const entry = { id: donation.id, coin: donation.coin, created: donation.created, send };
    writeJson(HISTORY_KEY, [entry, ...rest].slice(0, HISTORY_LIMIT));
};

export const forgetDonation = (id: string): void => {
    writeJson(
        HISTORY_KEY,
        readHistory().filter((entry) => entry.id !== id)
    );
};

export const readReminderContact = (): string => readString(REMIND_KEY) ?? '';

export const writeReminderContact = (contact: string): void => localStorage.setItem(REMIND_KEY, contact);
