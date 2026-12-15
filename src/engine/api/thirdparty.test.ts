import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

const session = vi.hoisted(() => ({ token: 'tok' as string | null }));

vi.mock('./session', () => ({
    withPlaybackSession: (url: string) => {
        if (!session.token || !url.startsWith('https://conductor.monochrome.st/')) return url;
        const parsed = new URL(url);
        parsed.searchParams.set('s', session.token);
        return parsed.toString();
    },
}));

const calls: { url: string; init?: RequestInit }[] = [];
let reply: (url: string) => Response | Promise<Response> = () => new Response('{}', { headers: { 'x-via': 'mono' } });

beforeAll(async () => {
    window.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input);
        calls.push({ url, init });
        return reply(url);
    }) as typeof fetch;
    const { installThirdPartyProxy } = await import('./thirdparty');
    installThirdPartyProxy();
});

beforeEach(() => {
    calls.length = 0;
    session.token = 'tok';
    reply = () => new Response('{}', { headers: { 'x-via': 'mono' } });
});

describe('third-party proxy', () => {
    test('routes lyric hosts through the conductor with the session', async () => {
        await fetch('https://lrclib.net/api/get?track_name=a&artist_name=b', { headers: { 'x-a': '1' } });
        expect(calls).toHaveLength(1);
        const url = new URL(calls[0]!.url);
        expect(url.origin + url.pathname).toBe('https://conductor.monochrome.st/v2/x/lrclib.net/api/get');
        expect(url.searchParams.get('track_name')).toBe('a');
        expect(url.searchParams.get('s')).toBe('tok');
        expect(calls[0]!.init?.headers).toBeUndefined();
    });

    test('goes direct without a session for protected hosts', async () => {
        session.token = null;
        await fetch('https://link.binimum.org/api/v1/isrc/X');
        expect(calls.map((c) => c.url)).toEqual(['https://link.binimum.org/api/v1/isrc/X']);
    });

    test('open hosts skip the session', async () => {
        session.token = null;
        await fetch('https://api.github.com/repos/monochrome-music/desktop-app/releases/latest');
        expect(calls[0]!.url).toBe('https://conductor.monochrome.st/v2/x/api.github.com/repos/monochrome-music/desktop-app/releases/latest');
    });

    test('leaves other hosts and paths alone', async () => {
        await fetch('https://api.github.com/user');
        await fetch('https://cdn.jsdelivr.net/npm/kuromoji/dict/base.dat.gz');
        await fetch('https://lrclib.net/api/publish', { method: 'POST' });
        expect(calls.map((c) => c.url)).toEqual([
            'https://api.github.com/user',
            'https://cdn.jsdelivr.net/npm/kuromoji/dict/base.dat.gz',
            'https://lrclib.net/api/publish',
        ]);
    });

    test('falls back to the original request when the proxy fails', async () => {
        reply = (url) => (url.includes('conductor') ? new Response('{"error":"UPSTREAM"}', { status: 502 }) : new Response('direct'));
        const res = await fetch('https://lrc.red/search.json?q=x');
        expect(await res.text()).toBe('direct');
        expect(calls.map((c) => new URL(c.url).hostname)).toEqual(['conductor.monochrome.st', 'lrc.red']);
    });

    test('passes upstream answers through, including misses', async () => {
        reply = () => new Response('', { status: 404, headers: { 'x-via': 'mono' } });
        const res = await fetch('https://lrclib.net/api/get?track_name=a');
        expect(res.status).toBe(404);
        expect(calls).toHaveLength(1);
    });

    test('proxies the shared spotify token request', async () => {
        await fetch('https://flxgjwpkztgpdywkgckk.supabase.co/functions/v1/spotify-token', { method: 'POST' });
        expect(calls[0]!.url).toBe('https://conductor.monochrome.st/v2/x/flxgjwpkztgpdywkgckk.supabase.co/functions/v1/spotify-token?s=tok');
        expect(calls[0]!.init?.method).toBe('POST');
    });
});
