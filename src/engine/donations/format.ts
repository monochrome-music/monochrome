import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import type { DonationGoal, Supporter } from './types';

const ICONS: Record<string, string> = {
    usdttrc20: 'usdt',
    usdterc20: 'usdt',
    usdtsol: 'usdt',
    usdcsol: 'usdc',
    bnbbsc: 'bnb',
};

const NETWORKS: Record<string, string> = {
    usdttrc20: 'trx',
    usdterc20: 'eth',
    usdtsol: 'sol',
    usdcsol: 'sol',
    usdc: 'eth',
};

const iconPath = (name: string): string => `/images/crypto/${name}.svg`;

export const coinIcon = (code: string): string => iconPath(ICONS[code] ?? code);

export const networkIcon = (code: string): string | null => {
    const network = NETWORKS[code];
    return network ? iconPath(network) : null;
};

export const coinTicker = (code: string): string => (code.replace(/(trc20|erc20|sol|bsc)$/, '') || code).toUpperCase();

export const formatCrypto = (value: number): string =>
    Number(value)
        .toFixed(8)
        .replace(/\.?0+$/, '');

export const formatUsd = (value: number): string => formatNumber(Number(value), { style: 'currency', currency: 'USD' });

export const goalPercent = (goal: DonationGoal): number => Math.max(0, Math.min(100, Number(goal.percent) || 0));

export const recurringPercent = (goal: DonationGoal): number =>
    Math.max(0, Math.min(goalPercent(goal), Number(goal.recurringPercent) || 0));

export const goalTarget = (goal: DonationGoal): string => {
    const count = Number(goal.count) || 0;
    const target = formatUsd(goal.goal);
    return count
        ? i18n.t('engine.donations.goal.targetWithCount', { goal: target, count })
        : i18n.t('engine.donations.goal.target', { goal: target });
};

export const uniqueSupporters = (supporters: readonly Supporter[] = []): Supporter[] => {
    const seen = new Set<string>();
    return supporters.filter((supporter) => {
        const key = supporter.id || supporter.name;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

export const formatCountdown = (seconds: number): string => {
    const left = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(left / 3600);
    const minutes = Math.floor((left % 3600) / 60);
    const secs = String(left % 60).padStart(2, '0');
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
};
