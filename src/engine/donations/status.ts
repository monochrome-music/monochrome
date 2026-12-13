import { formatCrypto } from './format';
import type { Donation } from './types';

export const DONATION_STEPS = ['Details', 'Send', 'Confirming', 'Received'] as const;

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

const paid = (donation: Donation): string =>
    donation.actuallyPaid > 0 ? `${formatCrypto(donation.actuallyPaid)} ${donation.coin.toUpperCase()}` : '';

export const donationHeadline = (donation: Donation): DonationHeadline => {
    const got = paid(donation);
    if (isReceived(donation))
        return {
            kind: 'done',
            title: got ? `Received ${got}` : 'Donation received',
            detail: 'Thank you for supporting Monochrome.',
        };
    if (donation.status === 'expired')
        return { kind: 'dead', title: 'Payment expired', detail: 'Nothing arrived before the deadline.' };
    if (DEAD.has(donation.status))
        return {
            kind: 'dead',
            title: `Payment ${donation.status}`,
            detail: 'Start a new donation to try again.',
        };
    if (donationStage(donation) === 2)
        return {
            kind: 'progress',
            title: got ? `${got} detected` : 'Payment detected',
            detail: 'Waiting for network confirmations. You can close this page and check back any time.',
        };
    return {
        kind: 'waiting',
        title: 'Waiting for your payment',
        detail: 'This page updates by itself once the payment is seen on the network.',
    };
};

export const donationLabel = (donation: Donation): string => {
    if (isReceived(donation)) return 'Received';
    if (DEAD.has(donation.status)) return donation.status.charAt(0).toUpperCase() + donation.status.slice(1);
    return donationStage(donation) === 2 ? 'Confirming' : 'Waiting';
};

export const pollDelay = (donation: Donation | null): number =>
    donation && donationStage(donation) === 2 ? 8000 : 5000;
