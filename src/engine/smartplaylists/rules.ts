import { compareText } from '@/i18n/format';
import type { SmartField, SmartOp, SmartRule, SmartRules, SmartSort, Track } from '../types';

export interface Candidate {
    track: Track;
    likedAt: number;
    playedAt: number;
    skippedAt: number;
    plays: number;
    skips: number;
}

type FieldType = 'flag' | 'text' | 'number' | 'date';

export const FIELD_TYPES: Record<SmartField, FieldType> = {
    liked: 'flag',
    artist: 'text',
    album: 'text',
    title: 'text',
    year: 'number',
    playCount: 'number',
    skipCount: 'number',
    likedAt: 'date',
    lastPlayed: 'date',
    lastSkipped: 'date',
};

export const TYPE_OPS: Record<FieldType, readonly SmartOp[]> = {
    flag: ['is'],
    text: ['contains', 'notContains', 'is', 'isNot'],
    number: ['atLeast', 'atMost', 'is'],
    date: ['inLast', 'notInLast'],
};

export const SMART_FIELDS = Object.keys(FIELD_TYPES) as SmartField[];

export const SMART_SORTS: readonly SmartSort[] = [
    'recentlyLiked',
    'mostPlayed',
    'leastPlayed',
    'recentlyPlayed',
    'leastRecentlyPlayed',
    'newest',
    'oldest',
    'title',
    'artist',
    'random',
];

const DAY_MS = 86_400_000;

const isNumeric = (value: string): boolean => value.trim() !== '' && Number.isFinite(Number(value));

export const isCompleteRule = ({ field, value }: SmartRule): boolean => {
    const type = FIELD_TYPES[field];
    return type === 'number' || type === 'date' ? isNumeric(value) && Number(value) >= 0 : value.trim() !== '';
};

export const isSupported = (smart: SmartRules): boolean =>
    (smart.match === 'all' || smart.match === 'any') &&
    SMART_SORTS.includes(smart.sort) &&
    smart.rules.every((rule) => {
        const type = Object.hasOwn(FIELD_TYPES, rule.field) ? FIELD_TYPES[rule.field] : null;
        return type !== null && TYPE_OPS[type].includes(rule.op) && isCompleteRule(rule);
    });

const yearOf = (track: Track): number => Number(track.album?.releaseDate?.slice(0, 4)) || 0;

const artistsOf = (track: Track): string[] =>
    track.artists.length ? track.artists.map((artist) => artist.name) : [track.artist.name];

const texts = (track: Track, field: SmartField): string[] => {
    if (field === 'artist') return artistsOf(track);
    if (field === 'album') return [track.album?.title ?? ''];
    return [track.version ? `${track.title} (${track.version})` : track.title, track.title];
};

const normal = (value: string): string => value.trim().toLowerCase();

const matchesText = (values: string[], op: SmartOp, value: string): boolean => {
    const wanted = normal(value);
    const list = values.map(normal);
    if (op === 'contains') return list.some((text) => text.includes(wanted));
    if (op === 'notContains') return !list.some((text) => text.includes(wanted));
    return list.includes(wanted) === (op === 'is');
};

const matchesNumber = (actual: number, op: SmartOp, wanted: number): boolean => {
    if (op === 'atLeast') return actual >= wanted;
    if (op === 'atMost') return actual <= wanted;
    return actual === wanted;
};

const matches = (item: Candidate, { field, op, value }: SmartRule, now: number): boolean => {
    const recent = (at: number) => (at > 0 && at >= now - Number(value) * DAY_MS) === (op === 'inLast');
    switch (field) {
        case 'liked':
            return item.likedAt > 0 === (value === 'true');
        case 'year': {
            const year = yearOf(item.track);
            return year > 0 && matchesNumber(year, op, Number(value));
        }
        case 'playCount':
            return matchesNumber(item.plays, op, Number(value));
        case 'skipCount':
            return matchesNumber(item.skips, op, Number(value));
        case 'likedAt':
            return recent(item.likedAt);
        case 'lastPlayed':
            return recent(item.playedAt);
        case 'lastSkipped':
            return recent(item.skippedAt);
        default:
            return matchesText(texts(item.track, field), op, value);
    }
};

const shuffleKey = (id: string, day: number): number => {
    let hash = 2166136261 ^ day;
    for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
    hash = Math.imul(hash ^ (hash >>> 15), 2246822519);
    return (hash ^ (hash >>> 13)) >>> 0;
};

const comparator = (sort: SmartSort, now: number): ((a: Candidate, b: Candidate) => number) => {
    switch (sort) {
        case 'recentlyLiked':
            return (a, b) => b.likedAt - a.likedAt;
        case 'mostPlayed':
            return (a, b) => b.plays - a.plays;
        case 'leastPlayed':
            return (a, b) => a.plays - b.plays;
        case 'recentlyPlayed':
            return (a, b) => b.playedAt - a.playedAt;
        case 'leastRecentlyPlayed':
            return (a, b) => a.playedAt - b.playedAt;
        case 'newest':
            return (a, b) => yearOf(b.track) - yearOf(a.track);
        case 'oldest':
            return (a, b) => (yearOf(a.track) || Infinity) - (yearOf(b.track) || Infinity) || 0;
        case 'title':
            return (a, b) => compareText(a.track.title, b.track.title);
        case 'artist':
            return (a, b) => compareText(artistsOf(a.track)[0] ?? '', artistsOf(b.track)[0] ?? '');
        case 'random': {
            const day = Math.floor(now / DAY_MS);
            return (a, b) => shuffleKey(a.track.id, day) - shuffleKey(b.track.id, day);
        }
    }
};

export const evaluate = (smart: SmartRules, candidates: readonly Candidate[], now: number): Track[] => {
    const test = (item: Candidate) => (rule: SmartRule) => matches(item, rule, now);
    const picked = candidates.filter(
        (item) =>
            !smart.rules.length ||
            (smart.match === 'any' ? smart.rules.some(test(item)) : smart.rules.every(test(item)))
    );
    const sorted = picked.sort(comparator(smart.sort, now)).map((item) => item.track);
    return smart.limit ? sorted.slice(0, smart.limit) : sorted;
};
