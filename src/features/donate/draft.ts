import type { DiscordMember, GiftBrand } from '@/engine/donations/types';

export type PayMethod = 'card' | 'crypto' | 'gift';

export interface Draft {
    method: PayMethod;
    monthly: boolean;
    amount: string;
    email: string;
    coin: string;
    name: string;
    message: string;
    member: DiscordMember | null;
    brand: GiftBrand;
    otherBrand: string;
    code: string;
    giftAmount: string;
}

export type PatchDraft = (patch: Partial<Draft>) => void;

export const PRESETS = { monthly: [3, 5, 10, 20], once: [5, 10, 25, 50] };
export const MIN_EUR = 1;
export const MAX_EUR = 10_000;

const DEFAULTS = { monthly: '5', once: '10' };

export const defaultAmount = (monthly: boolean): string => (monthly ? DEFAULTS.monthly : DEFAULTS.once);

const METHODS: readonly string[] = ['card', 'crypto', 'gift'] satisfies PayMethod[];

export const createDraft = (search: string): Draft => {
    const query = new URLSearchParams(search);
    const method = query.get('method') ?? '';
    const monthly = query.get('every') !== 'once';
    const amount = Number(query.get('amount'));
    return {
        method: METHODS.includes(method) ? (method as PayMethod) : 'card',
        monthly,
        amount: amount >= MIN_EUR && amount <= MAX_EUR ? String(amount) : defaultAmount(monthly),
        email: '',
        coin: '',
        name: '',
        message: '',
        member: null,
        brand: 'razer',
        otherBrand: '',
        code: '',
        giftAmount: '',
    };
};

export const isMonthlyDraft = (draft: Draft): boolean => draft.method === 'card' && draft.monthly;

export const draftNote = ({ name, message }: Draft): string => {
    const signed = name.trim() ? `— ${name.trim()}` : '';
    return [message.trim(), signed].filter(Boolean).join('\n');
};

export const isEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
