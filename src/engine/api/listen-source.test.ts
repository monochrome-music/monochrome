import { afterEach, describe, expect, test, vi } from 'vitest';
import { openAlternate, openListen } from '../downloads/source';
import { alternateListenUrl, fetchListen, listenDescriptor } from './listen-source';

const ID = '158277974031556608';

const serve = (...replies: (Response | Error)[]) => {
    const urls: URL[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = new URL(String(input));
        if (url.pathname === '/session') return Response.json({ session: 's', expires: 4_000_000_000 });
        urls.push(url);
        const reply = replies.shift() ?? new Response(null, { status: 500 });
        if (reply instanceof Error) throw reply;
        return reply;
    });
    return urls;
};

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

describe('alternateListenUrl', () => {
    test('asks for the alternate source and keeps the attempt', () => {
        const url = new URL(alternateListenUrl(listenDescriptor(ID, 'LOSSLESS', { attempt: 2, failed: 'newapi' })));
        expect(url.pathname.endsWith(`/listen/${ID}`)).toBe(true);
        expect(url.searchParams.get('alt')).toBe('1');
        expect(url.searchParams.get('n')).toBe('2');
        expect(url.searchParams.get('failed')).toBe('newapi');
    });

    test('omits the attempt on the first try', () => {
        const url = new URL(alternateListenUrl(listenDescriptor(ID, 'HIGH')));
        expect(url.searchParams.has('n')).toBe(false);
        expect(url.searchParams.get('q')).toBe('high');
    });
});

describe('fetchListen', () => {
    test('sends the failed source on every attempt', async () => {
        const urls = serve(new TypeError('network'), new Response('ok', { headers: { 'X-Source': 'b' } }));
        vi.useFakeTimers();
        try {
            const pending = fetchListen(ID, 'LOSSLESS', { from: 1, failed: 'a' });
            await vi.advanceTimersByTimeAsync(1000);
            const result = await pending;
            expect(result.source).toBe('b');
            expect(result.descriptor.attempt).toBe(2);
            expect(urls[0]?.searchParams.get('failed')).toBe('a');
            expect(urls[0]?.searchParams.get('n')).toBe('1');
            expect(urls[1]?.searchParams.get('failed')).toBe('a');
            expect(urls[1]?.searchParams.get('n')).toBe('2');
        } finally {
            vi.useRealTimers();
        }
    });

    test('stops at a 404', async () => {
        const urls = serve(new Response(null, { status: 404 }));
        await expect(fetchListen(ID, 'LOSSLESS')).rejects.toMatchObject({ code: 'NO_SOURCE' });
        expect(urls).toHaveLength(1);
    });
});

describe('download sources', () => {
    test('openListen passes the failed source and starting attempt', async () => {
        const urls = serve(new Response('ok'));
        const opened = await openListen(ID, 'LOSSLESS', { from: 3, failed: 'x' });
        expect(opened.descriptor.attempt).toBe(3);
        expect(urls[0]?.searchParams.get('failed')).toBe('x');
    });

    test('openAlternate returns null for a failed alternate', async () => {
        const urls = serve(new Response(null, { status: 502 }));
        const descriptor = listenDescriptor(ID, 'LOSSLESS', { attempt: 1 });
        expect(await openAlternate(descriptor, undefined)).toBeNull();
        expect(urls[0]?.searchParams.get('alt')).toBe('1');
    });
});
