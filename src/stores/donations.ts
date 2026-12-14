import { create } from 'zustand';
import {
    createDonation,
    DonationError,
    fetchCoins,
    fetchDonation,
    fetchGoal,
    isNotFound,
} from '@/engine/donations/api';
import { isReceived, isSettled, pollDelay } from '@/engine/donations/status';
import { forgetDonation, readHistory, readPending, rememberDonation, writePending } from '@/engine/donations/storage';
import type { Coin, Donation, DonationGoal, DonationRequest } from '@/engine/donations/types';
import { errorMessage } from '@/lib/error';
import { useDonationReminder } from './donationReminder';

const GOAL_TTL = 60_000;

interface DonationsState {
    goal: DonationGoal | null;
    coins: Coin[] | null;
    coinsError: string | null;
    coin: string | null;
    donations: Record<string, Donation>;
    history: string[];
    viewing: string | null;
    creating: boolean;
    formError: string | null;
    loadGoal: (force?: boolean) => Promise<void>;
    loadCoins: () => Promise<void>;
    loadHistory: () => Promise<void>;
    selectCoin: (code: string) => void;
    submit: (request: Omit<DonationRequest, 'coin'>) => Promise<void>;
    open: (id: string) => void;
    track: (id: string) => Promise<void>;
    reset: () => void;
    watch: () => () => void;
}

let goalAt = 0;
let pollTimer: ReturnType<typeof setTimeout> | undefined;
let watching = false;

const historyIds = () => readHistory().map((entry) => entry.id);

export const useDonations = create<DonationsState>()((set, get) => {
    const store = (donation: Donation) => {
        set((state) => ({ donations: { ...state.donations, [donation.id]: donation } }));
        if (!isReceived(donation)) return;
        void get().loadGoal(true);
        useDonationReminder.getState().promptOnce(donation.id);
    };

    const schedule = (id: string, donation: Donation | null) => {
        clearTimeout(pollTimer);
        if (watching) pollTimer = setTimeout(() => void poll(id), pollDelay(donation));
    };

    const poll = async (id: string) => {
        clearTimeout(pollTimer);
        if (readPending() !== id) return;
        let donation: Donation | null = null;
        try {
            donation = await fetchDonation(id);
            if (readPending() !== id) return;
            set({ viewing: id });
            store(donation);
            if (isSettled(donation)) return writePending(null);
        } catch (error) {
            if (isNotFound(error)) return get().reset();
        }
        schedule(id, donation);
    };

    return {
        goal: null,
        coins: null,
        coinsError: null,
        coin: null,
        donations: {},
        history: historyIds(),
        viewing: null,
        creating: false,
        formError: null,

        loadGoal: async (force = false) => {
            if (!force && Date.now() - goalAt < GOAL_TTL) return;
            goalAt = Date.now();
            try {
                set({ goal: await fetchGoal() });
            } catch {
                goalAt = 0;
            }
        },

        loadCoins: async () => {
            if (get().coins) return;
            set({ coinsError: null });
            try {
                const coins = await fetchCoins();
                set((state) => ({ coins, coin: state.coin ?? coins[0]?.code ?? null }));
            } catch (error) {
                set({ coinsError: errorMessage(error) });
            }
        },

        loadHistory: async () => {
            const entries = readHistory();
            const loaded = await Promise.all(
                entries.map(async (entry) => {
                    try {
                        return await fetchDonation(entry.id);
                    } catch (error) {
                        if (isNotFound(error)) forgetDonation(entry.id);
                        return null;
                    }
                })
            );
            set((state) => {
                const donations = { ...state.donations };
                for (const donation of loaded) if (donation) donations[donation.id] = donation;
                return { donations, history: historyIds() };
            });
        },

        selectCoin: (code) => set({ coin: code }),

        submit: async ({ message, discord }) => {
            const { coin, creating } = get();
            if (!coin || creating) return;
            set({ creating: true, formError: null });
            try {
                const donation = await createDonation({ coin, message, discord });
                rememberDonation(donation);
                writePending(donation.id);
                set({ viewing: donation.id, history: historyIds() });
                store(donation);
                schedule(donation.id, null);
            } catch (error) {
                const min = error instanceof DonationError ? error.min : undefined;
                set((state) => ({
                    formError: errorMessage(error),
                    coins: min
                        ? (state.coins?.map((entry) => (entry.code === coin ? { ...entry, min } : entry)) ?? null)
                        : state.coins,
                }));
            } finally {
                set({ creating: false });
            }
        },

        track: async (id) => {
            try {
                const donation = await fetchDonation(id);
                rememberDonation(donation);
                set((state) => ({ donations: { ...state.donations, [id]: donation }, history: historyIds() }));
            } catch {
                return;
            }
        },

        open: (id) => {
            writePending(id);
            set({ viewing: id });
            void poll(id);
        },

        reset: () => {
            clearTimeout(pollTimer);
            writePending(null);
            set({ viewing: null, formError: null });
        },

        watch: () => {
            watching = true;
            const pending = readPending();
            if (pending) {
                set({ viewing: pending });
                void poll(pending);
            }
            return () => {
                watching = false;
                clearTimeout(pollTimer);
            };
        },
    };
});
