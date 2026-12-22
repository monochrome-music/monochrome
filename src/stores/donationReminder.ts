import { create } from 'zustand';
import { i18n } from '@/i18n';
import { createReminder } from '@/engine/donations/api';
import { readReminderContact, writeReminderContact } from '@/engine/donations/storage';
import type { ReminderMethod } from '@/engine/donations/types';

interface DonationReminderState {
    contact: string;
    subscribe: (contact: string, method: ReminderMethod) => Promise<string>;
}

export const useDonationReminder = create<DonationReminderState>()((set) => ({
    contact: readReminderContact(),

    subscribe: async (contact, method) => {
        const reminder = await createReminder(contact, method);
        writeReminderContact(contact);
        set({ contact });
        return reminder.channel === 'discord'
            ? i18n.t('engine.donations.reminderDiscord', { name: reminder.name })
            : i18n.t('engine.donations.reminderEmail', { name: reminder.name });
    },
}));
