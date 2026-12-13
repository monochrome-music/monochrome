import { create } from 'zustand';
import { createReminder } from '@/engine/donations/api';
import { claimReminderPrompt, readReminderContact, writeReminderContact } from '@/engine/donations/storage';
import type { ReminderMethod } from '@/engine/donations/types';

interface DonationReminderState {
    contact: string;
    prompt: ReminderMethod | null;
    promptOnce: (donationId: string) => void;
    openPrompt: (method: ReminderMethod) => void;
    closePrompt: () => void;
    subscribe: (contact: string, method: ReminderMethod) => Promise<string>;
}

export const useDonationReminder = create<DonationReminderState>()((set) => ({
    contact: readReminderContact(),
    prompt: null,

    promptOnce: (donationId) => {
        if (claimReminderPrompt(donationId)) set({ prompt: 'crypto' });
    },

    openPrompt: (method) => set({ prompt: method }),

    closePrompt: () => set({ prompt: null }),

    subscribe: async (contact, method) => {
        const reminder = await createReminder(contact, method);
        writeReminderContact(contact);
        set({ contact });
        return reminder.channel === 'discord'
            ? `Reminder set. We sent ${reminder.name} a DM, use its Unsubscribe button to stop anytime.`
            : `Reminder set for ${reminder.name}. Every email has an unsubscribe link.`;
    },
}));
