import { describe, expect, it } from 'vitest';
import { describeFailedTracks, downloadTracksInOrder, downloadTracksWithRetry } from '../downloads.js';

function fakeApi(delays, { fail = [], failOnce = [] } = {}) {
    const state = { active: 0, peak: 0, calls: {} };
    return {
        state,
        async downloadTrack(id) {
            state.active += 1;
            state.peak = Math.max(state.peak, state.active);
            await new Promise((r) => setTimeout(r, delays[id]));
            state.active -= 1;
            state.calls[id] = (state.calls[id] || 0) + 1;
            if (failOnce.includes(id) && state.calls[id] === 1) throw new Error(`flaky ${id}`);
            if (fail.includes(id)) throw new Error(`boom ${id}`);
            return new Blob([new Uint8Array([0x66, 0x4c, 0x61, 0x43])], { type: 'audio/flac' });
        },
    };
}

const notification = () => {
    const el = document.createElement('div');
    el.innerHTML = '<div class="download-tracks"></div>';
    return el;
};

describe('downloadTracksInOrder', () => {
    it('downloads in parallel but yields in track order', async () => {
        const delays = [60, 10, 30, 5, 20, 15, 25, 8, 40];
        const api = fakeApi(delays);
        const tracks = delays.map((_, id) => ({ id, title: `t${id}` }));
        const el = notification();
        const seen = [];
        for await (const r of downloadTracksInOrder(tracks, {
            api,
            quality: 'LOSSLESS',
            signal: new AbortController().signal,
            notification: el,
        })) {
            seen.push([r.index, r.ok]);
        }
        expect(seen).toEqual(delays.map((_, i) => [i, true]));
        expect(api.state.peak).toBe(6);
        expect(el.querySelectorAll('.download-track').length).toBe(0);
    });

    it('reports failed tracks without stopping the rest', async () => {
        const api = fakeApi([5, 5, 5], { fail: [1] });
        const tracks = [0, 1, 2].map((id) => ({ id, title: `t${id}` }));
        const results = [];
        for await (const r of downloadTracksInOrder(tracks, {
            api,
            quality: 'LOSSLESS',
            signal: new AbortController().signal,
            notification: notification(),
        })) {
            results.push(r.ok);
        }
        expect(results).toEqual([true, false, true]);
    });

    it('retries failed tracks once and keeps their original position', async () => {
        const api = fakeApi([5, 5, 5, 5], { fail: [3], failOnce: [1] });
        const tracks = [0, 1, 2, 3].map((id) => ({ id, title: `t${id}` }));
        const results = [];
        for await (const r of downloadTracksWithRetry(tracks, {
            api,
            quality: 'LOSSLESS',
            signal: new AbortController().signal,
            notification: notification(),
        })) {
            results.push([r.index, r.ok, r.track.id]);
        }
        expect(results).toEqual([
            [0, true, 0],
            [2, true, 2],
            [1, true, 1],
            [3, false, 3],
        ]);
        expect(api.state.calls).toEqual({ 0: 1, 1: 2, 2: 1, 3: 2 });
    });
});

describe('describeFailedTracks', () => {
    it('lists the first few titles and counts the rest', () => {
        expect(describeFailedTracks(['a', 'b'])).toBe('a, b');
        expect(describeFailedTracks(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c and 2 More');
        expect(describeFailedTracks([])).toBe('');
    });
});
