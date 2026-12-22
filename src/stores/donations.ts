import { create } from 'zustand';
import { fetchCoins, fetchDonation, fetchGoal, isNotFound } from '@/engine/donations/api';
import { isReceived, isSettled, pollDelay } from '@/engine/donations/status';
import { forgetDonation, readHistory, rememberDonation } from '@/engine/donations/storage';
import type { Coin, Donation, DonationGoal } from '@/engine/donations/types';
import { errorMessage } from '@/lib/error';

const GOAL_TTL = 60_000;

interface DonationsState {
    goal: DonationGoal | null;
    coins: Coin[] | null;
    eurUsd: number | undefined;
    coinsError: string | null;
    donations: Record<string, Donation>;
    history: string[];
    loadGoal: (force?: boolean) => Promise<void>;
    loadCoins: () => Promise<void>;
    loadHistory: () => Promise<void>;
    add: (donation: Donation) => void;
    follow: (id: string, onMissing: () => void) => () => void;
}

let goalAt = 0;

const historyIds = () => readHistory().map((entry) => entry.id);

export const useDonations = create<DonationsState>()((set, get) => {
    const merge = (donations: readonly Donation[]) =>
        set((state) => {
            const next = { ...state.donations };
            for (const donation of donations) next[donation.id] = { ...next[donation.id], ...donation };
            return { donations: next, history: historyIds() };
        });

    const add = (donation: Donation) => {
        const before = get().donations[donation.id];
        rememberDonation(donation);
        merge([donation]);
        if (isReceived(donation) && !(before && isReceived(before))) void get().loadGoal(true);
    };

    return {
        goal: null,
        coins: null,
        eurUsd: undefined,
        coinsError: null,
        donations: {},
        history: historyIds(),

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
                set(await fetchCoins());
            } catch (error) {
                set({ coinsError: errorMessage(error) });
            }
        },

        loadHistory: async () => {
            const loaded = await Promise.all(
                readHistory().map(async ({ id, send }) => {
                    try {
                        return { ...(await fetchDonation(id)), ...(send && { send }) };
                    } catch (error) {
                        if (isNotFound(error)) forgetDonation(id);
                        return null;
                    }
                })
            );
            merge(loaded.filter((donation) => donation !== null));
        },

        add,

        follow: (id, onMissing) => {
            let stopped = false;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const poll = async () => {
                let donation: Donation | null = null;
                try {
                    donation = await fetchDonation(id);
                    if (stopped) return;
                    add(donation);
                    if (isSettled(donation)) return;
                } catch (error) {
                    if (stopped) return;
                    if (isNotFound(error)) return onMissing();
                }
                timer = setTimeout(() => void poll(), pollDelay(donation));
            };
            void poll();
            return () => {
                stopped = true;
                clearTimeout(timer);
            };
        },
    };
});
