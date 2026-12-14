import { i18n } from '@/i18n';
import { authBaseUrl } from '../accounts/config';
import type { Coin, Donation, DonationGoal, DonationRequest, Reminder, ReminderMethod } from './types';

interface ErrorBody {
    message?: string;
    code?: string;
    min?: number;
}

export class DonationError extends Error {
    readonly code?: string;
    readonly min?: number;

    constructor(body: ErrorBody) {
        super(body.message || i18n.t('engine.donations.error'));
        this.code = body.code;
        this.min = body.min;
    }
}

const call = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetch(`${authBaseUrl()}/api/donations${path}`, init);
    const body = (await response.json().catch(() => ({}))) as T & ErrorBody;
    if (!response.ok) throw new DonationError(body);
    return body;
};

const post = <T>(path: string, body: unknown): Promise<T> =>
    call<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const isNotFound = (error: unknown): boolean => error instanceof DonationError && error.code === 'NOT_FOUND';

export const fetchGoal = (): Promise<DonationGoal> => call<DonationGoal>('/goal');

export const fetchCoins = async (): Promise<Coin[]> => (await call<{ coins: Coin[] }>('/coins')).coins;

export const fetchDonation = (id: string): Promise<Donation> => call<Donation>(`/${encodeURIComponent(id)}`);

export const createDonation = (request: DonationRequest): Promise<Donation> => post<Donation>('', request);

export const createReminder = (contact: string, method: ReminderMethod): Promise<Reminder> =>
    post<Reminder>('/remind', { contact, method });
