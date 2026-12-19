import { describe, expect, test, vi } from 'vitest';

import { Player } from '../player.js';
import { isSamePlaybackGeneration, isUnsupportedMediaError } from '../playback-errors.js';

vi.mock('../ui.js', () => ({ UIRenderer: class {} }));

function createFailoverPlayer(streamInfo = { listenId: 'stream-0', attempt: 0 }) {
    return {
        currentTrack: { id: 'track-1' },
        currentStreamInfo: streamInfo,
        _handledStreamFailures: new WeakSet(),
        api: {
            streamCache: new Map([
                ['track-1', {}],
                ['other-track', {}],
            ]),
            tracksStreamerAPI: {
                streamCache: new Map([['track-1-provider', {}]]),
            },
        },
        preloadCache: new Map([['track-1', {}]]),
        listenRetry: null,
        setBuffering: vi.fn(),
        playTrackFromQueue: vi.fn(),
    };
}

describe('playback error classification', () => {
    test('recognizes an unsupported play promise', () => {
        expect(isUnsupportedMediaError(new DOMException('unsupported', 'NotSupportedError'))).toBe(true);
    });

    test('recognizes a native unsupported-source error', () => {
        expect(isUnsupportedMediaError({ target: { error: { code: 4 } } })).toBe(true);
        expect(isUnsupportedMediaError({ currentTarget: { error: { code: 4 } } })).toBe(true);
    });

    test('leaves autoplay, abort, and unrelated media errors alone', () => {
        expect(isUnsupportedMediaError(new DOMException('blocked', 'NotAllowedError'))).toBe(false);
        expect(isUnsupportedMediaError(new DOMException('aborted', 'AbortError'))).toBe(false);
        expect(isUnsupportedMediaError({ target: { error: { code: 3 } } })).toBe(false);
    });

    test('detects when an asynchronous error belongs to an older playback', () => {
        const player = { playbackSequence: 3 };

        expect(isSamePlaybackGeneration(player, 3)).toBe(true);
        player.playbackSequence = 4;
        expect(isSamePlaybackGeneration(player, 3)).toBe(false);
    });
});

describe('Player.failover', () => {
    test('retries the next source from the current position', () => {
        const player = createFailoverPlayer();
        const element = { currentTime: 42.5 };

        const handled = Player.prototype.failover.call(player, element, 'Source not supported');

        expect(handled).toBe(true);
        expect(player.listenRetry).toEqual({ id: 'track-1', attempt: 1 });
        expect(player.playTrackFromQueue).toHaveBeenCalledWith(42.5, 0, false, {
            preserveGestureToken: true,
        });
        expect([...player.preloadCache.keys()]).toEqual([]);
        expect([...player.api.streamCache.keys()]).toEqual(['other-track']);
        expect([...player.api.tracksStreamerAPI.streamCache.keys()]).toEqual([]);
    });

    test('handles duplicate errors from the same source only once', () => {
        const player = createFailoverPlayer();
        const element = { currentTime: 12 };

        expect(Player.prototype.failover.call(player, element, 'First error')).toBe(true);
        expect(Player.prototype.failover.call(player, element, 'Duplicate error')).toBe(true);

        expect(player.listenRetry).toEqual({ id: 'track-1', attempt: 1 });
        expect(player.playTrackFromQueue).toHaveBeenCalledOnce();
    });

    test('ignores a delayed error from an already failed source', () => {
        const player = createFailoverPlayer();
        const firstFailure = player.currentStreamInfo;

        Player.prototype.failover.call(player, { currentTime: 0 }, 'First failure');
        player.currentStreamInfo = { listenId: 'stream-1', attempt: 1 };

        expect(Player.prototype.failover.call(player, { currentTime: 0 }, 'Delayed failure', firstFailure)).toBe(true);
        expect(player.listenRetry).toEqual({ id: 'track-1', attempt: 1 });
        expect(player.playTrackFromQueue).toHaveBeenCalledOnce();
    });

    test('allows the next newly resolved source to fail over independently', () => {
        const player = createFailoverPlayer();
        const firstFailure = player.currentStreamInfo;

        Player.prototype.failover.call(player, { currentTime: 0 }, 'First failure');
        const secondFailure = (player.currentStreamInfo = { listenId: 'stream-1', attempt: 1 });
        Player.prototype.failover.call(player, { currentTime: 0 }, 'Second failure');

        expect(player._handledStreamFailures.has(firstFailure)).toBe(true);
        expect(player._handledStreamFailures.has(secondFailure)).toBe(true);
        expect(player.listenRetry).toEqual({ id: 'track-1', attempt: 2 });
        expect(player.playTrackFromQueue).toHaveBeenCalledTimes(2);
    });

    test('ignores a delayed error from an older source after a newer source already failed', () => {
        const player = createFailoverPlayer();
        const firstFailure = player.currentStreamInfo;

        Player.prototype.failover.call(player, { currentTime: 0 }, 'First failure');
        player.currentStreamInfo = { listenId: 'stream-1', attempt: 1 };
        Player.prototype.failover.call(player, { currentTime: 0 }, 'Second failure');

        expect(Player.prototype.failover.call(player, { currentTime: 0 }, 'Delayed first failure', firstFailure)).toBe(
            true
        );
        expect(player.listenRetry).toEqual({ id: 'track-1', attempt: 2 });
        expect(player.playTrackFromQueue).toHaveBeenCalledTimes(2);
    });

    test('stops after three fallback sources have failed', () => {
        const player = createFailoverPlayer({ listenId: 'stream-3', attempt: 3 });

        const handled = Player.prototype.failover.call(player, { currentTime: 18 }, 'Fourth failure');

        expect(handled).toBe(false);
        expect(player.listenRetry).toBeNull();
        expect(player.playTrackFromQueue).not.toHaveBeenCalled();
    });
});
