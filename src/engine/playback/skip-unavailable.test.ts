import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { NoSourceError } from '@/engine/api/errors';
import type { Track } from '@/engine/types';
import { PlayerCore } from './core';
import { MAX_SKIPS_IN_A_ROW } from './failover';
import { playNext, type Navigation } from './navigation';
import { REPEAT } from './queue-model';
import { resolveStream, type StreamInfo } from './stream';

vi.mock('./stream', async (original) => ({
    ...(await original<typeof import('./stream')>()),
    resolveStream: vi.fn(),
    loadElement: vi.fn(),
}));

const track = (id: string): Track =>
    ({
        id,
        title: id,
        duration: 100,
        artist: { id: '', name: '' },
        artists: [],
        copyrights: [],
        source: { type: 'catalog' },
    }) as never;

const stream = (id: string): StreamInfo => ({
    url: `https://example.com/${id}`,
    sourceUrl: '',
    listenId: id,
    source: 'auto',
    rid: null,
    attempt: 0,
    quality: null,
    crossfadable: true,
    probe: null,
    preloader: null,
});

describe('unavailable tracks', () => {
    let core: PlayerCore;
    let broken: Map<string, Error>;
    let tried: string[];
    let notices: string[];

    const play = async (ids: string[], repeat: 0 | 1 | 2 = REPEAT.OFF) => {
        core.queue.set(ids.map(track), 0);
        core.queue.repeat = repeat;
        await core.playFromQueue(0);
        await vi.waitFor(() => expect(core.loading).toBe(false));
    };

    beforeEach(() => {
        core = new PlayerCore();
        broken = new Map();
        tried = [];
        notices = [];
        const nav = { core, extension: {}, addToQueue: async () => undefined } as unknown as Navigation;
        core.hooks.playNext = () => playNext(nav);
        core.safePlay = async () => true;
        core.refreshServedQuality = () => undefined;
        core.preloader.request = () => undefined;
        core.events.on('unavailable', (item) => notices.push(item.id));
        vi.mocked(resolveStream).mockImplementation(async ({ id }) => {
            tried.push(id);
            const error = broken.get(id);
            if (error) throw error;
            return stream(id);
        });
    });

    afterEach(() => vi.restoreAllMocks());

    test('moves on to the next track and still says which one failed', async () => {
        broken.set('a', new NoSourceError());
        await play(['a', 'b', 'c']);
        expect(core.track?.id).toBe('b');
        expect(notices).toEqual(['a']);
        expect(core.error).toBeNull();
    });

    test('stays on the last track', async () => {
        broken.set('a', new NoSourceError());
        await play(['a']);
        expect(tried).toEqual(['a']);
        expect(core.error).not.toBeNull();
    });

    test('does not loop on a repeated track', async () => {
        broken.set('a', new NoSourceError());
        await play(['a', 'b'], REPEAT.ONE);
        expect(tried).toEqual(['a']);
    });

    test.each(['Play failed: 429', 'Play failed: 401'])('does not skip after "%s"', async (message) => {
        broken.set('a', new NoSourceError(message));
        await play(['a', 'b']);
        expect(core.track?.id).toBe('a');
    });

    test('does not skip while offline', async () => {
        vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        broken.set('a', new NoSourceError());
        await play(['a', 'b']);
        expect(core.track?.id).toBe('a');
    });

    test('gives up when everything fails', async () => {
        const ids = ['a', 'b', 'c'];
        for (const id of ids) broken.set(id, new NoSourceError('Play failed: 503'));
        await play(ids, REPEAT.ALL);
        expect(tried).toHaveLength(MAX_SKIPS_IN_A_ROW + 1);
    });
});
