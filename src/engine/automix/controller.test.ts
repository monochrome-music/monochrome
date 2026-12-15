import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { AutomixController, type AutomixGraph, type AutomixState } from './controller';
import { EV_ABORTED, EV_ENGAGED, EV_ENGAGE_FAILED, EV_HANDOFF_DONE, EV_IDLE, EV_STARVED } from './core';

vi.mock('./assets', () => ({
    loadSegueAssets: () => Promise.reject(new Error('not in tests')),
    segueWorkletUrl: () => 'about:blank',
    createAnalysisWorker: () => {
        throw new Error('not in tests');
    },
}));

interface Internals {
    state: AutomixState;
    job: Record<string, unknown> | null;
    node: { port: { postMessage(message: unknown): void } } | null;
    failedPairs: Set<string>;
    handleEvents(events: number, status: number[]): void;
}

const makeController = ({ supported = true } = {}) => {
    const posted: Record<string, unknown>[] = [];
    const node = { port: { postMessage: (message: Record<string, unknown>) => posted.push(message) } };
    const graph: AutomixGraph = {
        isReady: () => true,
        context: null,
        insert: null,
        setInsert: vi.fn(),
    };
    const controller = new AutomixController({
        graph,
        support: () => (supported ? { supported: true, reason: null } : { supported: false, reason: 'cpu' }),
    });
    const internals = controller as unknown as Internals;
    internals.node = node;
    const own = () => Object.assign(graph, { insert: node });
    return { controller, internals, posted, own };
};

const fakeJob = (internals: Internals, extra: Record<string, unknown> = {}) => {
    const job = {
        id: 1,
        a: { id: 'A' },
        b: { id: 'B' },
        ea: document.createElement('audio'),
        eb: document.createElement('audio'),
        pairKey: 'A>B',
        cancelled: false,
        fetches: new AbortController(),
        aRg: null,
        bRg: null,
        loaded: true,
        engageTries: 0,
        nextEngageAt: 0,
        handoffTimer: undefined,
        ...extra,
    };
    internals.job = job;
    return job;
};

const status = () => new Array<number>(16).fill(0);

describe('AutomixController', () => {
    beforeEach(() => {
        localStorage.clear();
        setSetting(SETTINGS.automix, true);
    });
    afterEach(() => localStorage.clear());

    it('stays inert when unsupported or disabled', () => {
        const { controller, internals } = makeController({ supported: false });
        expect(controller.isEnabled()).toBe(false);
        fakeJob(internals);
        internals.state = 'active';
        expect(controller.holding()).toBe(false);
        expect(controller.suppressesEnded(internals.job!.ea as HTMLMediaElement)).toBe(false);
        expect(controller.splitVolume(0.5, 1, 1)).toBeNull();
        setSetting(SETTINGS.automix, false);
        const off = makeController();
        expect(off.controller.isEnabled()).toBe(false);
        expect(off.controller.holding()).toBe(false);
    });

    it('holds crossfade back only once a transition is armed', () => {
        const { controller, internals } = makeController();
        fakeJob(internals);
        for (const state of ['idle', 'preparing', 'fallback', 'tail'] as const) {
            internals.state = state;
            expect(controller.holding()).toBe(false);
        }
        for (const state of ['armed', 'engaging', 'active', 'handover', 'handoff'] as const) {
            internals.state = state;
            expect(controller.holding()).toBe(true);
        }
        internals.job = null;
        expect(controller.holding()).toBe(false);
    });

    it('swallows ended only while the engine owns the output', () => {
        const { controller, internals } = makeController();
        const job = fakeJob(internals);
        internals.state = 'active';
        expect(controller.suppressesEnded(job.ea)).toBe(true);
        internals.state = 'armed';
        expect(controller.suppressesEnded(job.ea)).toBe(false);
        expect(internals.job).toBeNull();
        expect(controller.state).toBe('fallback');
        expect(internals.failedPairs.has('A>B')).toBe(true);
    });

    it('leaves volume to the graph unless the engine is inserted', () => {
        const { controller, internals, posted, own } = makeController();
        fakeJob(internals);
        expect(controller.splitVolume(0.5, 1.5, 1)).toBeNull();
        expect(posted).toHaveLength(0);
        own();
        expect(controller.splitVolume(0.5, 1.5, 1)).toBe(0.5);
        expect(posted[0]).toEqual({ type: 'gain', value: 1.5 });
        expect(posted).toContainEqual({ type: 'deck-gain', deck: 0, value: 1 });
        expect(posted).toContainEqual({ type: 'deck-gain', deck: 1, value: 1 });
    });

    it('aborts on user track changes but not on its own handover', () => {
        const { controller, internals, posted } = makeController();
        fakeJob(internals);
        internals.state = 'active';
        const element = document.createElement('audio');
        controller.beforeTrackChange({ element, stream: { url: '' } as never, automix: true });
        expect(internals.job).not.toBeNull();
        controller.beforeTrackChange();
        expect(internals.job).toBeNull();
        expect(controller.state).toBe('idle');
        expect(posted.some((m) => m.type === 'abort')).toBe(true);
    });

    it('cancels a prepared transition quietly', () => {
        const { controller, internals, posted } = makeController();
        const job = fakeJob(internals);
        internals.state = 'armed';
        controller.cancelJob('seek');
        expect(job.cancelled).toBe(true);
        expect(job.fetches.signal.aborted).toBe(true);
        expect(controller.state).toBe('idle');
        expect(posted.some((m) => m.type === 'abort')).toBe(false);
        expect(posted.some((m) => m.type === 'clear')).toBe(true);
    });

    it('lets engine events drive the transition states', () => {
        const { controller, internals } = makeController();
        const job = fakeJob(internals);
        internals.state = 'engaging';
        internals.handleEvents(EV_ENGAGED, status());
        expect(controller.state).toBe('active');
        internals.state = 'handoff';
        internals.handleEvents(EV_HANDOFF_DONE, status());
        expect(controller.state).toBe('tail');
        internals.handleEvents(EV_IDLE, status());
        expect(controller.state).toBe('idle');
        expect(internals.job).toBeNull();
        expect(job.cancelled).toBe(true);
    });

    it('retries a failed engage and falls back after too many tries', () => {
        const { controller, internals } = makeController();
        const job = fakeJob(internals);
        internals.state = 'engaging';
        internals.handleEvents(EV_ENGAGE_FAILED, status());
        expect(controller.state).toBe('armed');
        expect(internals.job).toBe(job);
        job.engageTries = 5;
        internals.state = 'engaging';
        internals.handleEvents(EV_ENGAGE_FAILED, status());
        expect(controller.state).toBe('fallback');
        expect(internals.job).toBeNull();
    });

    it('releases to live playback when a deck starves mid-blend', () => {
        const { controller, internals, posted } = makeController();
        fakeJob(internals);
        internals.state = 'active';
        internals.handleEvents(EV_STARVED, status());
        expect(controller.state).toBe('fallback');
        expect(internals.job).toBeNull();
        expect(posted.some((m) => m.type === 'abort')).toBe(false);
    });

    it('finishes in the tail when the engine aborts after the handover', () => {
        const { controller, internals } = makeController();
        fakeJob(internals);
        internals.state = 'handoff';
        internals.handleEvents(EV_ABORTED, status());
        expect(controller.state).toBe('tail');
        internals.handleEvents(EV_IDLE, status());
        expect(controller.state).toBe('idle');
    });
});
