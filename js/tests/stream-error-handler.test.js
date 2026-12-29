import { describe, expect, it, vi } from 'vitest';

import { createStreamErrorHandler } from '../stream-error-handler.js';

const waitForSessionCheck = () => new Promise((resolve) => setTimeout(resolve, 0));

function createHarness() {
    const element = {
        currentSrc: 'https://audio.example/old',
        src: 'https://audio.example/old',
        currentTime: 12,
    };
    const player = {
        activeElement: element,
        currentTrack: { id: 'old-track' },
        playbackSequence: 1,
        playTrackFromQueue: vi.fn(),
    };
    const clearPlaybackSession = vi.fn();
    const failStream = vi.fn();
    const warn = vi.fn();
    let resolveSessionCheck;
    const isPlaybackSessionRejected = vi.fn(
        () =>
            new Promise((resolve) => {
                resolveSessionCheck = resolve;
            })
    );
    const retryStream = createStreamErrorHandler({
        player,
        isPlaybackSessionRejected,
        clearPlaybackSession,
        failStream,
        now: () => 120000,
        warn,
    });

    return {
        element,
        player,
        clearPlaybackSession,
        failStream,
        warn,
        retryStream,
        resolveSessionCheck: (rejected) => resolveSessionCheck(rejected),
    };
}

describe('createStreamErrorHandler', () => {
    it('ignores a session result after a newer track takes ownership', async () => {
        const harness = createHarness();

        harness.retryStream(harness.element, 'Stream failed');
        harness.player.currentTrack = { id: 'new-track' };
        harness.element.currentSrc = 'https://audio.example/new';
        harness.element.src = 'https://audio.example/new';
        harness.resolveSessionCheck(true);
        await waitForSessionCheck();

        expect(harness.clearPlaybackSession).not.toHaveBeenCalled();
        expect(harness.player.playTrackFromQueue).not.toHaveBeenCalled();
        expect(harness.failStream).not.toHaveBeenCalled();
    });

    it('ignores a session result after the same track switches sources', async () => {
        const harness = createHarness();

        harness.retryStream(harness.element, 'Stream failed');
        harness.element.src = 'https://audio.example/new';
        harness.resolveSessionCheck(true);
        await waitForSessionCheck();

        expect(harness.clearPlaybackSession).not.toHaveBeenCalled();
        expect(harness.player.playTrackFromQueue).not.toHaveBeenCalled();
        expect(harness.failStream).not.toHaveBeenCalled();
    });

    it('ignores a session result after a newer playback starts loading', async () => {
        const harness = createHarness();

        harness.retryStream(harness.element, 'Stream failed');
        harness.player.playbackSequence += 1;
        harness.resolveSessionCheck(true);
        await waitForSessionCheck();

        expect(harness.clearPlaybackSession).not.toHaveBeenCalled();
        expect(harness.player.playTrackFromQueue).not.toHaveBeenCalled();
        expect(harness.failStream).not.toHaveBeenCalled();
    });

    it('renews the session when the failed playback is still current', async () => {
        const harness = createHarness();

        harness.retryStream(harness.element, 'Stream failed');
        harness.resolveSessionCheck(true);
        await waitForSessionCheck();

        expect(harness.clearPlaybackSession).toHaveBeenCalledOnce();
        expect(harness.player.playTrackFromQueue).toHaveBeenCalledWith(12);
        expect(harness.failStream).not.toHaveBeenCalled();
    });

    it('continues to source failover when the session is valid', async () => {
        const harness = createHarness();

        harness.retryStream(harness.element, 'Stream failed');
        harness.resolveSessionCheck(false);
        await waitForSessionCheck();

        expect(harness.clearPlaybackSession).not.toHaveBeenCalled();
        expect(harness.player.playTrackFromQueue).not.toHaveBeenCalled();
        expect(harness.failStream).toHaveBeenCalledOnce();
    });
});
