import type { ReminderMethod } from '@/engine/donations/types';
import type { MessageKey } from '@/i18n/keys';

export const METHODS: { value: ReminderMethod; label: MessageKey }[] = [
    { value: 'crypto', label: 'account.donate.methods.crypto' },
    { value: 'card', label: 'account.donate.methods.card' },
];
