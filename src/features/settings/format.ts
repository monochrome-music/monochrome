import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

export const percent = (value: number): string => formatNumber(value, { style: 'percent', maximumFractionDigits: 0 });
export const wholePercent = (value: number): string => percent(value / 100);
export const seconds = (value: number): string =>
    formatNumber(value, { style: 'unit', unit: 'second', unitDisplay: 'narrow' });
export const secondsLong = (value: number): string =>
    formatNumber(value, { style: 'unit', unit: 'second', unitDisplay: 'long' });
export const multiplier = (value: number): string =>
    i18n.t('settings.format.multiplier', {
        value: formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    });
export const decimal = (value: number): string => formatNumber(value, ONE_DECIMAL);
export const signedDecimal = (value: number): string =>
    formatNumber(value, { ...ONE_DECIMAL, signDisplay: 'exceptZero' });
export const decibels = (value: number): string => i18n.t('settings.format.decibels', { value: signedDecimal(value) });
export const hertz = (value: number | string): string =>
    i18n.t('settings.format.hertz', {
        value: typeof value === 'number' ? formatNumber(value, { useGrouping: false }) : value,
    });
export const kilo = (value: number): string => i18n.t('settings.format.kilo', { value: formatNumber(value / 1000) });
