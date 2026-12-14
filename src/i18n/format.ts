import { currentLanguage } from './index';

const cache = new Map<string, unknown>();

const memo = <T>(kind: string, options: object | undefined, make: (locale: string) => T): T => {
    const locale = currentLanguage();
    const key = `${kind}|${locale}|${JSON.stringify(options ?? {})}`;
    let hit = cache.get(key) as T | undefined;
    if (!hit) {
        hit = make(locale);
        cache.set(key, hit);
    }
    return hit;
};

type DateInput = Date | number | string;

const toDate = (value: DateInput) => (value instanceof Date ? value : new Date(value));

export const formatDate = (value: DateInput, options?: Intl.DateTimeFormatOptions): string =>
    memo('date', options, (l) => new Intl.DateTimeFormat(l, options ?? { dateStyle: 'medium' })).format(toDate(value));

export const formatTime = (value: DateInput, options?: Intl.DateTimeFormatOptions): string =>
    memo('time', options, (l) => new Intl.DateTimeFormat(l, options ?? { hour: 'numeric', minute: '2-digit' })).format(
        toDate(value)
    );

export const formatNumber = (value: number, options?: Intl.NumberFormatOptions): string =>
    memo('number', options, (l) => new Intl.NumberFormat(l, options)).format(value);

export const formatList = (items: string[], options?: Intl.ListFormatOptions): string =>
    memo('list', options, (l) => new Intl.ListFormat(l, options ?? { type: 'conjunction' })).format(items);

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
    ['second', 1],
];

export const formatRelative = (value: DateInput, now: number = Date.now()): string => {
    const diff = (toDate(value).getTime() - now) / 1000;
    const [unit, size] = UNITS.find(([, s]) => Math.abs(diff) >= s) ?? ['second', 1];
    return memo('relative', undefined, (l) => new Intl.RelativeTimeFormat(l, { numeric: 'auto' })).format(
        Math.round(diff / size),
        unit
    );
};

export const compareText = (a: string, b: string): number =>
    memo('collator', undefined, (l) => new Intl.Collator(l, { sensitivity: 'base', numeric: true })).compare(a, b);
