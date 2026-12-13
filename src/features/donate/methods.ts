import type { ReminderMethod } from '@/engine/donations/types';

export const METHODS: { value: ReminderMethod; label: string }[] = [
    { value: 'crypto', label: 'Crypto' },
    { value: 'card', label: 'Gift card' },
];
