// Sorting and filtering of any list: which options a list offers, and what they do. Nothing here touches the page.
import { formatKeyLong, getKeyRank, parseKey } from './musicalKey.js';
import { toSeconds } from './duration.js';

const byText = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const SHORT_SECONDS = 180;
const LONG_SECONDS = 300;

const isKnown = (value) => value !== null && value !== undefined && value !== '' && !Number.isNaN(value);
const nameOf = (item) => item.title || item.name || '';
const artistNamesOf = (item) =>
    (item.artists?.length ? item.artists : [item.artist])
        .map((artist) => (typeof artist === 'string' ? artist : artist?.name))
        .filter(Boolean);

function yearOf(item) {
    const year = parseInt(String(item.album?.releaseDate || item.releaseDate || item.streamStartDate || ''), 10);
    return year > 0 ? year : null;
}

const timeOf = (value) => (value ? new Date(value).getTime() || null : null);
export const getItemKey = (item) => parseKey(item.key, item.keyScale);

/** What a list can be sorted by. `isNewestFirst` marks the fields that start with the highest value. */
const SORT_FIELDS = [
    { id: 'title', label: 'Title', get: nameOf },
    { id: 'artist', label: 'Artist', get: (item) => artistNamesOf(item)[0] },
    { id: 'album', label: 'Album', get: (item) => item.album?.title },
    { id: 'added', label: 'Date Added', isNewestFirst: true, get: (item) => timeOf(item.addedAt || item.createdAt) },
    { id: 'modified', label: 'Date Modified', isNewestFirst: true, get: (item) => item.modifiedAt },
    { id: 'published', label: 'Date Published', isNewestFirst: true, get: (item) => item.dateAdded },
    { id: 'year', label: 'Year', isNewestFirst: true, get: yearOf },
    { id: 'duration', label: 'Length', get: (item) => toSeconds(item.duration) || null },
    { id: 'bpm', label: 'Tempo', get: (item) => Number(item.bpm) || null },
    {
        id: 'key',
        label: 'Key',
        get: (item) => {
            const key = getItemKey(item);
            return key && getKeyRank(key);
        },
    },
    { id: 'genre', label: 'Genre', get: (item) => item.genre },
    {
        id: 'tracks',
        label: 'Track Count',
        isNewestFirst: true,
        get: (item) => item.numberOfTracks || item.tracks?.length,
    },
    { id: 'bitrate', label: 'Bit Rate', isNewestFirst: true, get: (item) => item.bitrate },
];

const RELEASE_TYPES = { ALBUM: 'Album', EP: 'EP', SINGLE: 'Single' };
const formatOf = (item) => {
    if (item.format) return item.format;
    const tags = item.mediaMetadata?.tags || [];
    if (tags.includes('HIRES_LOSSLESS') || item.audioQuality === 'HI_RES_LOSSLESS') return 'Hi-Res';
    return { LOSSLESS: 'Lossless', HIGH: 'High', LOW: 'Low' }[item.audioQuality] || null;
};
const lengthOf = (item) => {
    const seconds = toSeconds(item.duration);
    if (!seconds) return null;
    if (seconds < SHORT_SECONDS) return 'Under 3 Minutes';
    return seconds <= LONG_SECONDS ? '3 to 5 Minutes' : 'Over 5 Minutes';
};
const LENGTH_ORDER = ['Under 3 Minutes', '3 to 5 Minutes', 'Over 5 Minutes'];

/** Filters with a list of choices. `get` returns the choice that an item belongs to. */
const CHOICE_FILTERS = [
    {
        id: 'key',
        label: 'Key',
        get: (item) => {
            const key = getItemKey(item);
            return key && formatKeyLong(key);
        },
    },
    { id: 'genre', label: 'Genre', get: (item) => item.genre },
    { id: 'length', label: 'Length', order: LENGTH_ORDER, get: lengthOf },
    { id: 'format', label: 'Quality', get: formatOf },
    { id: 'type', label: 'Type', get: (item) => RELEASE_TYPES[item.type] },
    {
        id: 'explicit',
        label: 'Content',
        get: (item) => (typeof item.explicit === 'boolean' ? (item.explicit ? 'Explicit' : 'Clean') : null),
    },
];

/** Filters with a lowest and a highest value. */
const RANGE_FILTERS = [
    { id: 'bpm', label: 'Tempo (BPM)', get: (item) => Number(item.bpm) || null },
    { id: 'year', label: 'Year', get: yearOf },
];

/** The sort fields that at least one item has a value for, so a list never offers an order that changes nothing. */
export const getSortFields = (items) =>
    SORT_FIELDS.filter(({ get }) => items.some((item) => isKnown(get(item)))).map((field) =>
        // Artists and playlists have names
        field.id === 'title' && !items.every(({ title }) => title) ? { ...field, label: 'Name' } : field
    );

/** The filters that would split this list, with their choices or limits. */
export function getFilterFields(items) {
    const choices = CHOICE_FILTERS.map(({ id, label, get, order }) => {
        const values = [...new Set(items.map(get).filter(isKnown))];
        values.sort((a, b) => (order ? order.indexOf(a) - order.indexOf(b) : byText.compare(a, b)));
        return { id, label, values, isSplit: values.length > 1 };
    });
    const ranges = RANGE_FILTERS.map(({ id, label, get }) => {
        const values = items.map(get).filter(isKnown);
        const [min, max] = values.length
            ? [Math.floor(values.reduce((a, b) => Math.min(a, b))), Math.ceil(values.reduce((a, b) => Math.max(a, b)))]
            : [0, 0];
        return { id, label, min, max, isRange: true, isSplit: min !== max };
    });
    return [...choices, ...ranges].filter(({ isSplit }) => isSplit);
}

/** The direction a field starts with: newest and highest first where people look for that, A to Z otherwise. */
export const startsDescending = (fieldId) => Boolean(SORT_FIELDS.find(({ id }) => id === fieldId)?.isNewestFirst);

/**
 * Returns the items in a new order. Items without a value for the field stay at the end in both directions, and equal
 * items keep their order. The field "order" is the order that the list came in.
 */
export function sortItems(items, fieldId, isDescending = false) {
    const field = SORT_FIELDS.find(({ id }) => id === fieldId);
    if (!field) return isDescending ? [...items].reverse() : [...items];
    const direction = isDescending ? -1 : 1;
    return items
        .map((item) => ({ item, value: field.get(item) }))
        .sort((a, b) => {
            if (!isKnown(a.value) || !isKnown(b.value)) return Number(isKnown(b.value)) - Number(isKnown(a.value));
            const difference =
                typeof a.value === 'string' ? byText.compare(a.value, String(b.value)) : a.value - b.value;
            return difference * direction;
        })
        .map(({ item }) => item);
}

/** Whether every word of the query is in the title, the artists, the album, or the genre of the item. */
export function matchesQuery(item, query) {
    const text = [nameOf(item), ...artistNamesOf(item), item.album?.title, item.genre, item.author]
        .join(' ')
        .toLowerCase();
    return query
        .toLowerCase()
        .split(/\s+/)
        .every((word) => text.includes(word));
}

/**
 * Returns the items that match the text and every filter.
 *
 * @param {object[]} items
 * @param {{ query?: string, filters?: Record<string, string | { min?: number|null, max?: number|null }> }} options
 */
export function filterItems(items, { query = '', filters = {} } = {}) {
    const checks = Object.entries(filters).flatMap(([id, wanted]) => {
        if (typeof wanted === 'string') {
            const { get } = CHOICE_FILTERS.find((filter) => filter.id === id);
            return wanted ? [(item) => get(item) === wanted] : [];
        }
        const { get } = RANGE_FILTERS.find((filter) => filter.id === id);
        const min = wanted.min ?? -Infinity;
        const max = wanted.max ?? Infinity;
        if (min === -Infinity && max === Infinity) return [];
        return [
            (item) => {
                const value = get(item);
                return isKnown(value) && value >= min && value <= max;
            },
        ];
    });
    if (query.trim()) checks.push((item) => matchesQuery(item, query.trim()));
    return checks.length ? items.filter((item) => checks.every((check) => check(item))) : [...items];
}

export const countActiveFilters = (filters) =>
    Object.values(filters).filter((value) =>
        typeof value === 'string' ? value : value.min != null || value.max != null
    ).length;
