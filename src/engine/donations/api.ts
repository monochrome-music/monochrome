import { i18n } from '@/i18n';
import { authBaseUrl } from '../accounts/config';
import type {
    CardRequest,
    CoinList,
    CryptoRequest,
    DiscordMember,
    Donation,
    DonationGoal,
    GiftRequest,
    Reminder,
    ReminderMethod,
    Subscription,
} from './types';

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

export const fetchCoins = (): Promise<CoinList> => call<CoinList>('/coins');

export const fetchDonation = (id: string): Promise<Donation> => call<Donation>(`/${encodeURIComponent(id)}`);

export const createCryptoDonation = (request: CryptoRequest): Promise<Donation> => post<Donation>('', request);

export const createCardDonation = (request: CardRequest): Promise<Donation> =>
    post<Donation>('/card', { ...request, ui: 'elements' });

export const sendGiftCard = (request: GiftRequest): Promise<unknown> => post('/giftcard', { ...request, email: '' });

export const searchMembers = async (query: string, signal: AbortSignal): Promise<DiscordMember[]> =>
    (await call<{ members: DiscordMember[] }>(`/members?q=${encodeURIComponent(query)}`, { signal })).members;

export const fetchSubscription = (id: string, token: string): Promise<Subscription> =>
    call<Subscription>(`/manage/${encodeURIComponent(id)}?t=${encodeURIComponent(token)}`);

export const changeSubscription = (id: string, token: string, action: 'cancel' | 'resume'): Promise<Subscription> =>
    post<Subscription>(`/manage/${encodeURIComponent(id)}`, { t: token, action });

export const sendManageLink = (email: string): Promise<unknown> => post('/manage-link', { email });

export const createReminder = (contact: string, method: ReminderMethod): Promise<Reminder> =>
    post<Reminder>('/remind', { contact, method });
