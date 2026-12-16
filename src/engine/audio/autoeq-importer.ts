import { API_ROOT } from '@/engine/api/http';
import { getOne, putOne } from '@/engine/storage/idb';
import { parseRawData } from './autoeq-parse';
import type { FrequencyPoint } from './biquad';

export type HeadphoneType = 'over-ear' | 'in-ear';

export interface HeadphoneEntry {
    name: string;
    type: HeadphoneType;
    path: string;
    fileName: string;
}

interface CachedIndex {
    timestamp: number;
    data: HeadphoneEntry[];
}

interface TreeResponse {
    tree: { path: string }[];
}

const CACHE_KEY = 'autoeq_index_v4';
const CACHE_TTL = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 8000;
const REPO = 'jaakkopasanen/AutoEq';

const entry = (name: string, type: HeadphoneType, path: string, fileName: string): HeadphoneEntry => ({
    name,
    type,
    path,
    fileName,
});

export const POPULAR_HEADPHONES: readonly HeadphoneEntry[] = [
    entry(
        'Sony WH-1000XM5 (Rtings)',
        'over-ear',
        'Rtings/Bruel & Kjaer 5128 over-ear/Sony WH-1000XM5',
        'Sony WH-1000XM5.csv'
    ),
    entry(
        'Apple AirPods Pro2 (Rtings)',
        'in-ear',
        'Rtings/Bruel & Kjaer 5128 in-ear/Apple AirPods Pro2',
        'Apple AirPods Pro2.csv'
    ),
    entry(
        'Sony WF-1000XM5 (Rtings)',
        'in-ear',
        'Rtings/Bruel & Kjaer 5128 in-ear/Sony WF-1000XM5',
        'Sony WF-1000XM5.csv'
    ),
    entry(
        'Samsung Galaxy Buds3 Pro (Rtings)',
        'in-ear',
        'Rtings/Bruel & Kjaer 5128 in-ear/Samsung Galaxy Buds3 Pro',
        'Samsung Galaxy Buds3 Pro.csv'
    ),
    entry(
        'Sennheiser HD 600 (Rtings)',
        'over-ear',
        'Rtings/Bruel & Kjaer 5128 over-ear/Sennheiser HD 600',
        'Sennheiser HD 600.csv'
    ),
];

const FALLBACK_INDEX: readonly HeadphoneEntry[] = [
    ...POPULAR_HEADPHONES,
    entry('Sennheiser HD 600 (Filk)', 'over-ear', 'Filk/over-ear/Sennheiser HD 600', 'Sennheiser HD 600.csv'),
    entry(
        'Sennheiser HD 600 (Innerfidelity)',
        'over-ear',
        'Innerfidelity/over-ear/Sennheiser HD 600',
        'Sennheiser HD 600.csv'
    ),
    entry(
        'Samsung Galaxy Buds2 Pro (Rtings)',
        'in-ear',
        'Rtings/Bruel & Kjaer 5128 in-ear/Samsung Galaxy Buds2 Pro',
        'Samsung Galaxy Buds2 Pro.csv'
    ),
    entry('Sony WF-1000XM5 (Kazi)', 'in-ear', 'Kazi/in-ear/Sony WF-1000XM5', 'Sony WF-1000XM5.csv'),
    entry(
        'Samsung Galaxy Buds3 Pro (DHRME)',
        'in-ear',
        'DHRME/in-ear/Samsung Galaxy Buds3 Pro',
        'Samsung Galaxy Buds3 Pro.csv'
    ),
    entry(
        'Apple AirPods Pro (Super Review)',
        'in-ear',
        'Super Review/in-ear/Apple AirPods Pro',
        'Apple AirPods Pro.csv'
    ),
    entry(
        'Sennheiser HD 600 (2020) (Kuulokenurkka)',
        'over-ear',
        'Kuulokenurkka/over-ear/Sennheiser HD 600 (2020)',
        'Sennheiser HD 600 (2020).csv'
    ),
];

const EXCLUDED = [
    'parametriceq',
    'fixedbandeq',
    'graphiceq',
    'convolution',
    'fixed band eq',
    'parametric eq',
    'graphic eq',
];

const fetchWithTimeout = async (url: string): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        return await fetch(url, { signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
};

const readCache = async (): Promise<CachedIndex | undefined> => {
    try {
        return await getOne<CachedIndex>('settings', CACHE_KEY);
    } catch {
        return undefined;
    }
};

const toEntry = (path: string): HeadphoneEntry | null => {
    if (!path.startsWith('results/') || !(path.endsWith('.csv') || path.endsWith('.txt'))) return null;
    const parts = path.split('/');
    if (parts.length < 4) return null;
    const fileName = parts.pop() ?? '';
    const lower = fileName.toLowerCase();
    if (EXCLUDED.some((word) => lower.includes(word))) return null;
    const lowerPath = path.toLowerCase();
    const inEar = lowerPath.includes('in-ear') || lowerPath.includes('iem') || lowerPath.includes('earbud');
    return {
        name: `${parts[parts.length - 1]} (${parts[1]})`,
        type: inEar ? 'in-ear' : 'over-ear',
        path: parts.slice(1).join('/'),
        fileName,
    };
};

const fetchServerIndex = async (): Promise<HeadphoneEntry[] | null> => {
    try {
        const response = await fetchWithTimeout(`${API_ROOT}/v2/autoeq/index`);
        if (!response.ok) return null;
        const { entries } = (await response.json()) as { entries?: HeadphoneEntry[] };
        return entries?.length ? entries : null;
    } catch {
        return null;
    }
};

const fetchGithubIndex = async (): Promise<HeadphoneEntry[] | null> => {
    const response = await fetchWithTimeout(`https://api.github.com/repos/${REPO}/git/trees/master?recursive=1`);
    if (!response.ok) return null;
    const { tree } = (await response.json()) as TreeResponse;
    const entries = tree.map((item) => toEntry(item.path)).filter((e): e is HeadphoneEntry => e !== null);
    entries.sort((a, b) => a.name.localeCompare(b.name));
    return entries;
};

export const fetchAutoEqIndex = async (): Promise<readonly HeadphoneEntry[]> => {
    const cached = await readCache();
    if (cached?.data && Date.now() - cached.timestamp < CACHE_TTL) return cached.data;
    try {
        const entries = (await fetchServerIndex()) ?? (await fetchGithubIndex());
        if (!entries?.length) return cached?.data ?? FALLBACK_INDEX;
        await putOne('settings', { timestamp: Date.now(), data: entries } satisfies CachedIndex, CACHE_KEY).catch(
            () => undefined
        );
        return entries;
    } catch {
        return cached?.data ?? FALLBACK_INDEX;
    }
};

export const fetchHeadphoneData = async (headphone: HeadphoneEntry): Promise<FrequencyPoint[]> => {
    const path = headphone.path.split('/').map(encodeURIComponent).join('/');
    const file = encodeURIComponent(headphone.fileName);
    const query = new URLSearchParams({ path: headphone.path, file: headphone.fileName });
    const urls = [
        `${API_ROOT}/v2/autoeq/profile?${query}`,
        `https://raw.githubusercontent.com/${REPO}/master/results/${path}/${file}`,
        `https://cdn.jsdelivr.net/gh/${REPO}@master/results/${path}/${file}`,
    ];
    for (const url of urls) {
        try {
            const response = await fetchWithTimeout(url);
            if (!response.ok) continue;
            const text = (await response.text()).trim();
            if (text.startsWith('<!') || text.startsWith('<html')) continue;
            const points = parseRawData(text);
            if (points.length) return points;
        } catch {
            continue;
        }
    }
    throw new Error(`Failed to fetch data for ${headphone.name}`);
};

export const searchHeadphones = (
    query: string,
    entries: readonly HeadphoneEntry[],
    type: HeadphoneType | 'all' = 'all',
    limit = 100
): HeadphoneEntry[] => {
    const needle = query.toLowerCase().trim();
    return entries
        .filter((e) => (type === 'all' || e.type === type) && (!needle || e.name.toLowerCase().includes(needle)))
        .slice(0, limit);
};

export const loadAutoEqTargets = () => import('./autoeq-data');
