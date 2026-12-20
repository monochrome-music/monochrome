export interface Coin {
    code: string;
    name: string;
    min: number;
    minUsd?: number;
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
    status: string;
    payAmount: number;
    actuallyPaid: number;
    payAddress: string;
    extraId?: string;
    walletUri?: string;
    created: string;
    expires?: string;
}

export interface DonationRequest {
    coin: string;
    message: string;
    discord: string;
}

export type ReminderMethod = 'crypto' | 'card';

export interface Reminder {
    channel: 'discord' | 'email';
    name: string;
}
