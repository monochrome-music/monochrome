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
    test('routes protected hosts through the conductor with the session', async () => {
        await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&q=a', { headers: { 'x-a': '1' } });
        expect(calls).toHaveLength(1);
        const url = new URL(calls[0]!.url);
        expect(url.origin + url.pathname).toBe(
            'https://conductor.monochrome.st/v2/x/translate.googleapis.com/translate_a/single'
        );
        expect(url.searchParams.get('q')).toBe('a');
        expect(url.searchParams.get('s')).toBe('tok');
        expect(calls[0]!.init?.headers).toBeUndefined();
    });

    test('goes direct without a session for protected hosts', async () => {
        session.token = null;
        await fetch('https://translate.googleapis.com/translate_a/single?q=x');
        expect(calls.map((c) => c.url)).toEqual(['https://translate.googleapis.com/translate_a/single?q=x']);
    });

    test('open hosts skip the session', async () => {
        session.token = null;
        await fetch('https://api.github.com/repos/monochrome-music/desktop-app/releases/latest');
        expect(calls[0]!.url).toBe(
            'https://conductor.monochrome.st/v2/x/api.github.com/repos/monochrome-music/desktop-app/releases/latest'
        );
    });

    test('leaves other hosts and paths alone, including lyric hosts now served by /v2/lyrics', async () => {
        await fetch('https://api.github.com/user');
        await fetch('https://cdn.jsdelivr.net/npm/kuromoji/dict/base.dat.gz');
        await fetch('https://lrclib.net/api/get?track_name=a');
        await fetch('https://flxgjwpkztgpdywkgckk.supabase.co/functions/v1/spotify-token', { method: 'POST' });
        expect(calls.map((c) => c.url)).toEqual([
            'https://api.github.com/user',
            'https://cdn.jsdelivr.net/npm/kuromoji/dict/base.dat.gz',
            'https://lrclib.net/api/get?track_name=a',
            'https://flxgjwpkztgpdywkgckk.supabase.co/functions/v1/spotify-token',
        ]);
    });

    test('falls back to the original request when the proxy fails', async () => {
        reply = (url) =>
            url.includes('conductor') ? new Response('{"error":"UPSTREAM"}', { status: 502 }) : new Response('direct');
        const res = await fetch('https://api.dicebear.com/9.x/identicon/svg?seed=x');
        expect(await res.text()).toBe('direct');
        expect(calls.map((c) => new URL(c.url).hostname)).toEqual(['conductor.monochrome.st', 'api.dicebear.com']);
    });

    test('passes upstream answers through, including misses', async () => {
        reply = () => new Response('', { status: 404, headers: { 'x-via': 'mono' } });
        const res = await fetch('https://trackerapi.artistgrid.cx/sh/x');
        expect(res.status).toBe(404);
        expect(calls).toHaveLength(1);
    });
});
