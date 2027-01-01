import { afterEach, describe, expect, test, vi } from 'vitest';
import { openAlternate, openListen } from '../downloads/source';
import { fetchListen, playUrl, requestPlay } from './listen-source';

const ID = '158277974031556608';

type Reply = Response | Error | ((init?: RequestInit) => Promise<Response>);

const play = (n: number, extra: Record<string, unknown> = {}) =>
    Response.json({
        url: `https://node.test/a/t${n}`,
        rid: `r${n}`,
        exp: 0,
        quality: 'lossless',
        lossless: true,
        source: `s${n}`,
        ...extra,
    });

const serve = (plays: Reply[], streams: Reply[] = []) => {
    const asked: URL[] = [];
    const fetched: URL[] = [];
    const reports: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = new URL(String(input));
        if (url.pathname === '/session') return Response.json({ session: 's', expires: 4_000_000_000 });
        if (url.pathname.startsWith('/api/v2/report/')) {
            reports.push(url.pathname.split('/').pop() ?? '');
            return new Response(null, { status: 204 });
        }
        const queue = url.pathname.startsWith('/api/v2/play/') ? plays : streams;
        (queue === plays ? asked : fetched).push(url);
        const reply = queue.shift() ?? new Response(null, { status: 500 });
        if (reply instanceof Error) throw reply;
        return typeof reply === 'function' ? reply(init) : reply;
    });
    return { asked, fetched, reports };
};

afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
});

describe('playUrl', () => {
    test('builds the conductor play URL', () => {
        expect(playUrl('x:abc_DEF-123', 'LOSSLESS')).toBe(
            'https://api.spectrima.org/api/v2/play/x%3Aabc_DEF-123?q=lossless'
        );
        expect(playUrl(ID, 'HIGH', 'r1')).toBe(`https://api.spectrima.org/api/v2/play/${ID}?q=high&failed=r1`);
    });
});

describe('requestPlay', () => {
    test('returns the signed link and rid', async () => {
        serve([play(1)]);
        const d = await requestPlay(ID, 'LOSSLESS', { attempt: 2 });
        expect(d).toMatchObject({
            url: 'https://node.test/a/t1',
            rid: 'r1',
            source: 's1',
            attempt: 2,
            quality: 'LOSSLESS',
        });
    });

    test('stops at a 404', async () => {
        const { asked } = serve([Response.json({ error: 'NOT_AVAILABLE' }, { status: 404 })]);
        await expect(requestPlay(ID, 'LOSSLESS')).rejects.toMatchObject({ code: 'NO_SOURCE' });
        expect(asked).toHaveLength(1);
    });

    test('waits out a rate limit', async () => {
        vi.useFakeTimers();
        const { asked } = serve([new Response(null, { status: 429, headers: { 'Retry-After': '2' } }), play(1)]);
        const pending = requestPlay(ID, 'HIGH');
        await vi.advanceTimersByTimeAsync(1900);
        expect(asked).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(200);
        expect((await pending).rid).toBe('r1');
    });

    test('waits longer after each rate limit', async () => {
        vi.useFakeTimers();
        const limited = () => new Response(null, { status: 429, headers: { 'Retry-After': '1' } });
        const { asked } = serve([limited(), limited(), limited(), limited(), limited(), limited(), play(1)]);
        const pending = requestPlay(ID, 'HIGH');
        await vi.advanceTimersByTimeAsync(10_000);
        expect(asked.length).toBeLessThan(6);
        await vi.advanceTimersByTimeAsync(25_000);
        expect((await pending).rid).toBe('r1');
        expect(asked).toHaveLength(7);
    });

    test('resolves a link that is relative to the service', async () => {
        serve([play(1, { url: '/api/media/audio/t1' })]);
        expect((await requestPlay(ID, 'HIGH')).url).toBe('https://api.spectrima.org/api/media/audio/t1');
    });
});

describe('fetchListen', () => {
    test('reports the failed rid when the link fails', async () => {
        const { asked, reports } = serve(
            [play(1), play(2, { source: 'b' })],
            [new TypeError('network'), new Response('ok', { headers: { 'X-Source': 'b' } })]
        );
        const result = await fetchListen(ID, 'LOSSLESS', { from: 1 });
        expect(result.source).toBe('b');
        expect(result.descriptor.attempt).toBe(2);
        expect(asked[0]?.searchParams.has('failed')).toBe(false);
        expect(asked[1]?.searchParams.get('failed')).toBe('r1');
        expect(reports).toEqual(['r2']);
    });

    test('times out a link that never sends headers', async () => {
        const hang = (init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) =>
                init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
            );
        serve([play(1), play(2)], [hang, new Response('ok')]);
        const result = await fetchListen(ID, 'LOSSLESS', { timeoutMs: 20 });
        expect(result.descriptor.rid).toBe('r2');
    });
});

describe('download sources', () => {
    test('openListen passes the failed rid and starting attempt', async () => {
        const { asked } = serve([play(1)], [new Response('ok')]);
        const opened = await openListen(ID, 'LOSSLESS', { from: 3, failed: 'r0' });
        expect(opened.descriptor.attempt).toBe(3);
        expect(asked[0]?.searchParams.get('failed')).toBe('r0');
    });

    test('openAlternate asks for another source and returns null when it fails', async () => {
        const { asked } = serve([play(1), play(2)], [new Response('ok'), new Response(null, { status: 502 })]);
        const opened = await openListen(ID, 'LOSSLESS');
        expect(await openAlternate(opened.descriptor, undefined)).toBeNull();
        expect(asked[1]?.searchParams.get('failed')).toBe('r1');
    });
});
