export interface Coin {
    code: string;
    name: string;
    min: number;
    minUsd?: number;
    usd?: number;
}

export interface CoinList {
    coins: Coin[];
    eurUsd?: number;
}

export interface Supporter {
    id?: string;
    name: string;
    avatar?: string;
}

export interface DonationGoal {
    percent: number;
    raised: number;
    goal: number;
    count: number;
    recurring?: number;
    recurringPercent?: number;
    supporters: Supporter[];
}

export interface Donation {
    id: string;
    coin: string;
    coinName?: string;
    currency?: string;
    status: string;
    payAmount: number;
    actuallyPaid: number;
    payAddress: string;
    extraId?: string;
    walletUri?: string;
    created: string;
    expires?: string;
    clientSecret?: string;
    publishableKey?: string;
    send?: number;
}

export interface Credit {
    message: string;
    discord: string;
}

export interface CryptoRequest extends Credit {
    coin: string;
}

export interface CardRequest extends Credit {
    amount: number;
    monthly: boolean;
    email: string;
}

export type GiftBrand = 'razer' | 'apple' | 'other';

export interface GiftRequest {
    brand: GiftBrand;
    other: string;
    code: string;
    amount: string;
    name: string;
    message: string;
    discord: string;
    credit: boolean;
}

export interface DiscordMember {
    id: string;
    username: string;
    displayName: string;
    avatar?: string;
}

export interface Subscription {
    id: string;
    usd: number;
    currency?: string;
    since: string | null;
    total: number;
    payments: number;
    state: 'active' | 'canceling' | 'ended';
    next: string | null;
}

export type ReminderMethod = 'crypto' | 'card';

export interface Reminder {
    channel: 'discord' | 'email';
    name: string;
}
