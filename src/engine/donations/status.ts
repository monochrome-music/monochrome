import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { coinTicker, formatCrypto, formatMoney } from './format';
import type { Donation } from './types';

const DONATION_STEPS = ['Details', 'Send', 'Confirming', 'Received'] as const;

const DONE = new Set(['confirmed', 'sending', 'finished', 'partially_paid']);
const DEAD = new Set(['failed', 'refunded', 'expired']);

type DonationKind = 'waiting' | 'progress' | 'done' | 'dead';

interface DonationHeadline {
    kind: DonationKind;
    title: string;
    detail: string;
}

export const isReceived = (donation: Donation): boolean => DONE.has(donation.status);

export const isSettled = (donation: Donation): boolean => isReceived(donation) || DEAD.has(donation.status);

export const donationStage = (donation: Donation): number => {
    if (isReceived(donation)) return DONATION_STEPS.length;
    if (donation.status === 'confirming' || donation.actuallyPaid > 0) return 2;
    return 1;
};

const DEAD_TITLES: Record<string, MessageKey> = {
    failed: 'engine.donations.status.failed',
    refunded: 'engine.donations.status.refunded',
    expired: 'engine.donations.status.expired',
};

const DEAD_LABELS: Record<string, MessageKey> = {
    failed: 'engine.donations.label.failed',
    refunded: 'engine.donations.label.refunded',
    expired: 'engine.donations.label.expired',
};

export const isCard = (donation: Donation): boolean => donation.coin === 'card';

export const isMonthly = (donation: Donation): boolean => isCard(donation) && donation.payAddress !== 'once';

export const donationAmount = (donation: Donation, value: number): string =>
    isCard(donation) ? formatMoney(value, donation.currency) : `${formatCrypto(value)} ${coinTicker(donation.coin)}`;

const paid = (donation: Donation): string =>
    donation.actuallyPaid > 0 ? donationAmount(donation, donation.actuallyPaid) : '';

export const donationHeadline = (donation: Donation): DonationHeadline => {
    const got = paid(donation);
    if (isReceived(donation))
        return {
            kind: 'done',
            title: got
                ? i18n.t('engine.donations.status.receivedAmount', { amount: got })
                : i18n.t('engine.donations.status.received'),
            detail: i18n.t('engine.donations.status.thanks'),
        };
    if (donation.status === 'expired')
        return {
            kind: 'dead',
            title: i18n.t('engine.donations.status.expired'),
            detail: i18n.t('engine.donations.status.expiredDetail'),
        };
    if (DEAD.has(donation.status))
        return {
            kind: 'dead',
            title: i18n.t(DEAD_TITLES[donation.status] ?? 'engine.donations.status.failed'),
            detail: i18n.t('engine.donations.status.retry'),
        };
    if (donationStage(donation) === 2)
        return {
            kind: 'progress',
            title: got
                ? i18n.t('engine.donations.status.detectedAmount', { amount: got })
                : i18n.t('engine.donations.status.detected'),
            detail: i18n.t('engine.donations.status.confirming'),
        };
    return {
        kind: 'waiting',
        title: i18n.t('engine.donations.status.waiting'),
        detail: i18n.t(
            isCard(donation) ? 'engine.donations.status.cardWaitingDetail' : 'engine.donations.status.waitingDetail'
        ),
    };
};

export const donationLabel = (donation: Donation): string => {
    if (isReceived(donation)) return i18n.t('engine.donations.label.received');
    if (DEAD.has(donation.status)) return i18n.t(DEAD_LABELS[donation.status] ?? 'engine.donations.label.failed');
    return donationStage(donation) === 2
        ? i18n.t('engine.donations.label.confirming')
        : i18n.t('engine.donations.label.waiting');
};

export const pollDelay = (donation: Donation | null): number =>
    donation && donationStage(donation) === 2 ? 8000 : 5000;
