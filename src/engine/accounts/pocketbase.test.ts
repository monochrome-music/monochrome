import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./auth', () => ({ getSession: async () => ({ user: { id: 'user-1' } }) }));

const BASE = 'https://pb.example.test';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

type Handler = (url: URL, init: RequestInit) => Response;
let handler: Handler;
const calls: { url: URL; init: RequestInit }[] = [];

const load = async () => {
    vi.resetModules();
    return import('./pocketbase');
};

beforeEach(() => {
    localStorage.setItem('monochrome-pocketbase-url', `${BASE}/`);
    calls.length = 0;
    vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
        const url = new URL(input);
        calls.push({ url, init });
        return handler(url, init);
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});

const health = json.bind(null, { code: 200, message: 'API is healthy.', data: {} });

describe('custom PocketBase sync', () => {
    it('reads the user record without credentials', async () => {
        handler = (url) =>
            url.pathname === '/api/health'
                ? health()
                : json({ items: [{ id: 'rec', firebase_id: 'user-1', library: '{}', user_playlists: '{"a":1}' }] });
        const { readSync } = await load();
        expect(await readSync()).toMatchObject({ appUserId: 'user-1', userPlaylists: '{"a":1}' });
        const list = calls[1]!;
        expect(list.url.pathname).toBe('/api/collections/DB_users/records');
        expect(list.url.searchParams.get('filter')).toBe('firebase_id="user-1"');
        expect(list.init.credentials).toBe('omit');
        expect(new Headers(list.init.headers).has('authorization')).toBe(false);
    });

    it('creates a missing record and patches only what changed', async () => {
        handler = (url, init) => {
            if (url.pathname === '/api/health') return health();
            if (init.method === 'POST' || init.method === 'PATCH') return json({ id: 'rec', firebase_id: 'user-1' });
            return json({ items: [] });
        };
        const { writeSync } = await load();
        await writeSync({ userPlaylists: { a: 1 } } as never);
        const patch = calls.at(-1)!;
        expect(patch.init.method).toBe('PATCH');
        expect(patch.url.pathname).toBe('/api/collections/DB_users/records/rec');
        expect(JSON.parse(patch.init.body as string)).toEqual({ user_playlists: '{"a":1}' });
    });

    it('keeps using the sync endpoint on servers that are not PocketBase', async () => {
        handler = (url) => (url.pathname === '/api/health' ? json({}, 404) : json({ library: {} }));
        const { readSync } = await load();
        await readSync();
        expect(calls.at(-1)!.url.pathname).toBe('/api/sync');
    });

    it('reaches a server whose saved address has no scheme', async () => {
        localStorage.setItem('monochrome-pocketbase-url', 'pb.example.test');
        handler = (url) => (url.pathname === '/api/health' ? health() : json({ items: [{ id: 'rec' }] }));
        const { readSync } = await load();
        await readSync();
        expect(calls.map(({ url }) => url.origin)).toEqual([BASE, BASE]);
    });

    it('adds a scheme only where one is missing', async () => {
        const { withScheme } = await import('./config');
        expect(withScheme(' music.example.test/pb ')).toBe('https://music.example.test/pb');
        expect(withScheme('localhost:8090')).toBe('http://localhost:8090');
        expect(withScheme('localhost.example.test')).toBe('https://localhost.example.test');
        expect(withScheme('http://10.0.0.2:8090')).toBe('http://10.0.0.2:8090');
        expect(withScheme('')).toBe('');
    });

    it('explains an unreachable database and probes again next time', async () => {
        handler = () => {
            throw new TypeError('Failed to fetch');
        };
        const { readSync } = await load();
        await expect(readSync()).rejects.toThrow(/pb\.example\.test/);
        handler = (url) => (url.pathname === '/api/health' ? health() : json({ items: [{ id: 'rec' }] }));
        await expect(readSync()).resolves.toBeTruthy();
    });

    it('uses the sync endpoint when a healthy server has no user collection', async () => {
        handler = (url) => {
            if (url.pathname === '/api/health') return health();
            return url.pathname === '/api/sync' ? json({ appUserId: 'user-1' }) : json({}, 404);
        };
        const { readSync, writeSync } = await load();
        expect(await readSync()).toMatchObject({ appUserId: 'user-1' });
        calls.length = 0;
        await writeSync({ history: [] });
        expect(calls.map(({ url, init }) => `${init.method} ${url.pathname}`)).toEqual(['PATCH /api/sync']);
    });

    it('reports the missing collection when there is no sync endpoint either', async () => {
        handler = (url) =>
            url.pathname === '/api/health' ? health() : json({ message: `Missing ${url.pathname}` }, 404);
        const { readSync } = await load();
        await expect(readSync()).rejects.toThrow(/DB_users/);
    });

    it('does not switch endpoints on other errors and keeps long ids', async () => {
        handler = (url) => (url.pathname === '/api/health' ? health() : json({}, 403));
        const { readSync } = await load();
        await expect(readSync()).rejects.toThrow();
        expect(calls.some(({ url }) => url.pathname === '/api/sync')).toBe(false);
        handler = () => new Response('{"items":[{"id":"rec","library":{"albums":{"a":{"id":152440329587396608}}}}]}');
        expect(await readSync()).toMatchObject({ library: { albums: { a: { id: '152440329587396608' } } } });
    });
});
