import { beforeEach, describe, expect, it } from 'vitest';
import {
    cleanAmount,
    coinIcon,
    coinTicker,
    formatCountdown,
    formatCrypto,
    goalTarget,
    networkIcon,
    parseAmount,
    paymentUri,
    quoteCoin,
    uniqueSupporters,
} from './format';
import { donationHeadline, donationLabel, donationStage, isSettled, pollDelay } from './status';
import { readHistory, rememberDonation } from './storage';
import type { Donation } from './types';

const donation = (patch: Partial<Donation> = {}): Donation => ({
    id: 'd1',
    coin: 'btc',
    status: 'waiting',
    payAmount: 0.0005,
    actuallyPaid: 0,
    payAddress: 'addr',
    created: '2026-12-11T00:00:00Z',
    ...patch,
});

describe('donation status', () => {
    it('walks through the steps', () => {
        expect(donationStage(donation())).toBe(1);
        expect(donationStage(donation({ status: 'confirming' }))).toBe(2);
        expect(donationStage(donation({ actuallyPaid: 0.1 }))).toBe(2);
        expect(donationStage(donation({ status: 'finished' }))).toBe(4);
    });

    it('describes each state', () => {
        expect(donationHeadline(donation()).kind).toBe('waiting');
        expect(donationHeadline(donation({ status: 'partially_paid', actuallyPaid: 0.25 })).title).toBe(
            'Received 0.25 BTC'
        );
        expect(
            donationHeadline(donation({ coin: 'card', currency: 'eur', status: 'finished', actuallyPaid: 5 })).title
        ).toBe('Received €5');
        expect(donationHeadline(donation({ status: 'expired' })).title).toBe('Payment expired');
        expect(donationHeadline(donation({ status: 'refunded' })).kind).toBe('dead');
        expect(donationHeadline(donation({ status: 'confirming' })).title).toBe('Payment detected');
    });

    it('labels history rows and settles final states', () => {
        expect(donationLabel(donation({ status: 'failed' }))).toBe('Failed');
        expect(donationLabel(donation({ status: 'confirming' }))).toBe('Confirming');
        expect(isSettled(donation({ status: 'sending' }))).toBe(true);
        expect(isSettled(donation())).toBe(false);
        expect(pollDelay(donation({ status: 'confirming' }))).toBe(8000);
        expect(pollDelay(null)).toBe(5000);
    });
});

describe('donation format', () => {
    it('formats amounts and coins', () => {
        expect(formatCrypto(0.0005)).toBe('0.0005');
        expect(formatCrypto(2)).toBe('2');
        expect(coinTicker('usdttrc20')).toBe('USDT');
        expect(coinTicker('sol')).toBe('SOL');
        expect(coinIcon('usdtsol')).toBe('/images/crypto/usdt.svg');
        expect(networkIcon('usdtsol')).toBe('/images/crypto/sol.svg');
        expect(networkIcon('btc')).toBeNull();
        expect(formatCountdown(3725)).toBe('1:02:05');
        expect(formatCountdown(65)).toBe('1:05');
    });

    it('turns euros into a coin amount without going under the minimum', () => {
        const btc = { code: 'btc', name: 'Bitcoin', min: 0.0001, usd: 50_000 };
        expect(quoteCoin(btc, 10, 1.1)).toEqual({ amount: 0.00022, raised: false });
        expect(quoteCoin(btc, 2, 1.1)).toEqual({ amount: 0.0001, raised: true });
        expect(quoteCoin({ ...btc, usd: undefined }, 10, 1.1)).toEqual({ amount: 0.0001, raised: false });
    });

    it('puts the chosen amount in the wallet link', () => {
        expect(paymentUri('addr', 'bitcoin:addr?amount=0.1&label=x', 0.2, 0.1)).toBe('bitcoin:addr?amount=0.2&label=x');
        expect(paymentUri('addr', 'bitcoin:addr?amount=0.1', 0.1, 0.1)).toBe('bitcoin:addr?amount=0.1');
        expect(paymentUri('addr', 'ethereum:addr?value=1e17', 0.2, 0.1)).toBe('addr');
        expect(paymentUri('addr', undefined, 0.2, 0.1)).toBe('addr');
    });

    it('cleans typed amounts', () => {
        expect(cleanAmount('12,345')).toBe('12.34');
        expect(cleanAmount('€1a0')).toBe('10');
        expect(parseAmount('7.5')).toBe(7.5);
        expect(parseAmount('')).toBe(0);
    });

    it('summarises the goal and dedupes supporters', () => {
        expect(goalTarget({ percent: 1, raised: 10, goal: 1000, count: 1, supporters: [] })).toBe(
            'raised of $1,000.00 goal · 1 donation'
        );
        expect(uniqueSupporters([{ id: 'a', name: 'A' }, { id: 'a', name: 'A2' }, { name: 'B' }])).toHaveLength(2);
    });
});

describe('donation storage', () => {
    beforeEach(() => localStorage.clear());

    it('keeps the ten most recent donations', () => {
        for (let i = 0; i < 12; i++) rememberDonation(donation({ id: `d${i}` }));
        rememberDonation(donation({ id: 'd5' }));
        const ids = readHistory().map((entry) => entry.id);
        expect(ids).toHaveLength(10);
        expect(ids[0]).toBe('d5');
        expect(ids.filter((id) => id === 'd5')).toHaveLength(1);
    });

    it('keeps the chosen crypto amount when a donation is seen again', () => {
        rememberDonation(donation({ send: 0.002 }));
        rememberDonation(donation());
        expect(readHistory()[0]?.send).toBe(0.002);
    });
});
