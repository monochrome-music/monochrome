import { authApi } from '@/engine/accounts/client';
import { validateTheme, type ThemeSpec } from './model';

interface RawTheme {
    id: string;
    author: string;
    name: string;
    description: string;
    installs: number;
    created: string;
    spec: unknown;
    expand?: { author?: { username?: string | null; display_name?: string | null } };
}

interface RawPage {
    page: number;
    totalPages: number;
    items: RawTheme[];
}

export interface CommunityTheme {
    id: string;
    name: string;
    author: string;
    description: string;
    installs: number;
    spec: ThemeSpec;
}

export interface CommunityPage {
    items: CommunityTheme[];
    more: boolean;
}

export type CommunitySort = 'popular' | 'new';

const toTheme = (raw: RawTheme): CommunityTheme | null => {
    if (!raw.spec || typeof raw.spec !== 'object') return null;
    const spec = validateTheme(raw.spec);
    const author = spec.author || raw.expand?.author?.display_name || raw.expand?.author?.username || '';
    return { id: raw.id, name: spec.name, author, description: raw.description, installs: raw.installs, spec };
};

export const listCommunityThemes = async (
    options: { q?: string; sort?: CommunitySort; mine?: boolean; page?: number },
    signal?: AbortSignal
): Promise<CommunityPage> => {
    const params = new URLSearchParams({ perPage: '24', page: String(options.page ?? 1) });
    if (options.q?.trim()) params.set('q', options.q.trim());
    if (options.sort === 'popular') params.set('sort', 'popular');
    if (options.mine) params.set('mine', '1');
    const page = await authApi<RawPage>(`/api/themes?${params}`, { signal });
    return {
        items: page.items.map(toTheme).filter((item): item is CommunityTheme => item !== null),
        more: page.page < page.totalPages,
    };
};

export const publishTheme = (spec: ThemeSpec, description = ''): Promise<RawTheme> =>
    authApi<RawTheme>('/api/themes', {
        method: 'POST',
        body: JSON.stringify({ spec: validateTheme(spec), description: description.slice(0, 300) }),
    });

export const deleteCommunityTheme = (id: string): Promise<null> =>
    authApi<null>(`/api/themes/${encodeURIComponent(id)}`, { method: 'DELETE' });

export const countInstall = (id: string): void => {
    void authApi<null>(`/api/themes/${encodeURIComponent(id)}/install`, { method: 'POST' }).catch(() => undefined);
};
