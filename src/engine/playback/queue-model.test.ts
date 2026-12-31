import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Track } from '@/engine/types';
import { loadPosition, loadQueue, savePosition, saveQueue } from './persistence';
import { QueueModel, REPEAT } from './queue-model';

const track = (id: string, overrides: Partial<Track> = {}): Track => ({
    kind: 'track',
    id,
    title: `Track ${id}`,
    version: null,
    duration: 120,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'Artist' },
    artists: [{ id: 'a', name: 'Artist' }],
    album: { id: 'al', title: 'Album', cover: null, releaseDate: null, label: null, copyright: null },
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
    ...overrides,
});

const ids = (model: QueueModel) => model.active.map((e) => e.track.id);

const seeded = () => {
    let seed = 7;
    return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
};

const model = (count = 5, start = 0) => {
    const m = new QueueModel(seeded());
    m.set(
        Array.from({ length: count }, (_, i) => track(String(i))),
        start
    );
    return m;
};

describe('shuffle', () => {
    test('starts a new queue shuffled when asked', () => {
        const m = new QueueModel(seeded());
        const tracks = Array.from({ length: 20 }, (_, i) => track(String(i)));
        m.set(tracks, 4, true);
        expect(m.shuffle).toBe(true);
        expect(m.current?.track.id).toBe('4');
        expect(m.isLast).toBe(false);
        const rest = ids(m).slice(1);
        expect(rest).toHaveLength(19);
        expect(rest).not.toEqual([...rest].sort((a, b) => Number(a) - Number(b)));
        m.set(tracks, 4);
        expect(m.shuffle).toBe(false);
        expect(ids(m)).toEqual(tracks.map((item) => item.id));
    });

    test('keeps the current track first and restores original order', () => {
        const m = model(6, 2);
        m.toggleShuffle();
        expect(m.shuffle).toBe(true);
        expect(m.index).toBe(0);
        expect(m.current?.track.id).toBe('2');
        expect([...ids(m)].sort()).toEqual(['0', '1', '2', '3', '4', '5']);
        m.index = 3;
        const playing = m.current?.track.id;
        m.toggleShuffle();
        expect(ids(m)).toEqual(['0', '1', '2', '3', '4', '5']);
        expect(m.current?.track.id).toBe(playing);
    });

    test('additions while shuffled survive unshuffle', () => {
        const m = model(3);
        m.toggleShuffle();
        m.add([track('x')], true);
        m.addNext([track('y')]);
        expect(ids(m)[1]).toBe('y');
        m.toggleShuffle();
        expect(ids(m)).toEqual(['0', 'y', '1', '2', 'x']);
    });

    test('set resets shuffle', () => {
        const m = model(3);
        m.toggleShuffle();
        m.set([track('a')], 0);
        expect(m.shuffle).toBe(false);
    });
});

describe('repeat', () => {
    test('cycles off, all, one', () => {
        const m = model();
        expect(m.cycleRepeat()).toBe(REPEAT.ALL);
        expect(m.cycleRepeat()).toBe(REPEAT.ONE);
        expect(m.cycleRepeat()).toBe(REPEAT.OFF);
    });

    test('peekNext wraps only with repeat all', () => {
        const m = model(3, 2);
        expect(m.peekNext()).toBeNull();
        m.cycleRepeat();
        expect(m.peekNext()?.track.id).toBe('0');
    });

    test('crossfade candidate skips unplayable tracks and respects repeat', () => {
        const m = new QueueModel();
        m.set([track('a'), track('b', { unavailable: true }), track('c')], 0);
        expect(m.findPlayable((t) => !t.unavailable)?.index).toBe(2);
        m.index = 2;
        expect(m.findPlayable((t) => !t.unavailable)).toBeNull();
        m.cycleRepeat();
        expect(m.findPlayable((t) => !t.unavailable)?.index).toBe(0);
        m.cycleRepeat();
        expect(m.findPlayable((t) => !t.unavailable)).toBeNull();
    });
});

describe('reorder and removal', () => {
    test('move tracks the current index', () => {
        const m = model(5, 2);
        m.move(2, 4);
        expect(m.index).toBe(4);
        m.move(0, 4);
        expect(m.index).toBe(3);
        m.move(4, 0);
        expect(m.index).toBe(4);
        m.move(9, 0);
        expect(ids(m)).toHaveLength(5);
    });

    test('remove reports what to do with playback', () => {
        const m = model(3, 1);
        expect(m.remove(0)).toBe('kept');
        expect(m.index).toBe(0);
        expect(m.remove(0)).toBe('play');
        expect(m.current?.track.id).toBe('2');
        expect(m.remove(0)).toBe('stop');
        expect(m.index).toBe(-1);
    });

    test('add starts playback only without a current track', () => {
        const m = new QueueModel();
        expect(m.add([track('a'), track('b')], false)).toBe(true);
        expect(m.index).toBe(0);
        expect(m.add([track('c')], true)).toBe(false);
        expect(ids(m)).toEqual(['a', 'b', 'c']);
    });

    test('clear keeps only the current entry', () => {
        const m = model(4, 2);
        m.clear(m.current);
        expect(ids(m)).toEqual(['2']);
        expect(m.index).toBe(0);
        m.clear(null);
        expect(ids(m)).toEqual([]);
        expect(m.index).toBe(-1);
    });
});

describe('restore', () => {
    beforeEach(() => localStorage.clear());

    test('round-trips through the mono storage format', () => {
        const m = model(4, 1);
        m.toggleShuffle();
        m.cycleRepeat();
        saveQueue(m.snapshot());
        const raw = JSON.parse(localStorage.getItem('monochrome-queue') ?? '{}');
        expect(raw.shuffleActive).toBe(true);
        expect(raw.repeatMode).toBe(1);
        expect(raw.queue).toHaveLength(4);

        const restored = new QueueModel();
        const snapshot = loadQueue();
        expect(snapshot).not.toBeNull();
        if (!snapshot) return;
        restored.restore(snapshot);
        expect(ids(restored)).toEqual(ids(m));
        expect(restored.current?.track.id).toBe('1');
        expect(restored.repeat).toBe(REPEAT.ALL);
        restored.toggleShuffle();
        expect(ids(restored)).toEqual(['0', '1', '2', '3']);
        expect(restored.current?.track.id).toBe('1');
    });

    test('rejects an out-of-range index', () => {
        localStorage.setItem('monochrome-queue', JSON.stringify({ queue: [], currentQueueIndex: 3 }));
        expect(loadQueue()?.index).toBe(-1);
    });

    test('stores each entry once and restores the exact duplicate after shuffled edits', () => {
        const m = new QueueModel(seeded());
        m.set([track('x', { title: 'First' }), track('x', { title: 'Second' }), track('y')], 1);
        m.toggleShuffle();
        m.addNext([track('z')]);
        m.remove(ids(m).indexOf('y'));
        saveQueue(m.snapshot());
        const raw = JSON.parse(localStorage.getItem('monochrome-queue')!);
        expect(raw.queue).toHaveLength(3);
        expect(raw.shuffleOrder).toEqual([1, 2, 0]);
        expect(raw.shuffledQueue).toBeUndefined();
        expect(raw.originalQueueBeforeShuffle).toBeUndefined();
        const restored = new QueueModel();
        restored.restore(loadQueue()!);
        expect(restored.current?.track.title).toBe('Second');
        restored.toggleShuffle();
        expect(ids(restored)).toEqual(['x', 'x', 'z']);
        expect(restored.index).toBe(1);
        expect(restored.snapshot().shuffled).toEqual([]);
    });

    test('reads legacy shuffle snapshots including duplicates and ignores inactive lists', () => {
        const saved = {
            queue: [{ id: 'old' }],
            originalQueueBeforeShuffle: [{ id: 'a' }, { id: 'a' }, { id: 'b' }],
            shuffledQueue: [{ id: 'a' }, { id: 'b' }, { id: 'a' }],
            shuffleActive: true,
            currentQueueIndex: 2,
        };
        localStorage.setItem('monochrome-queue', JSON.stringify(saved));
        const restored = new QueueModel();
        restored.restore(loadQueue()!);
        expect(ids(restored)).toEqual(['a', 'b', 'a']);
        restored.toggleShuffle();
        expect(restored.index).toBe(1);
        localStorage.setItem('monochrome-queue', JSON.stringify({ ...saved, shuffleActive: false }));
        restored.restore(loadQueue()!);
        expect(ids(restored)).toEqual(['old']);
        expect(restored.snapshot().shuffled).toEqual([]);
    });

    test('falls back to the normal queue when a stored permutation is corrupt', () => {
        const saved = { queue: [{ id: 'a' }, { id: 'b' }], shuffleActive: true, shuffleOrder: [0, 0] };
        localStorage.setItem('monochrome-queue', JSON.stringify(saved));
        expect(loadQueue()).toMatchObject({ shuffle: false, shuffled: [] });
    });

    test('does not interrupt playback when the queue exceeds storage quota', () => {
        const write = vi.fn(() => {
            throw new DOMException('Full', 'QuotaExceededError');
        });
        vi.stubGlobal('localStorage', { setItem: write });
        try {
            expect(() => saveQueue(model().snapshot())).not.toThrow();
            expect(write).toHaveBeenCalled();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    test('saves position unless at start or near the end', () => {
        savePosition('a', 42.37, 200);
        expect(loadPosition('a')).toBe(42.3);
        expect(loadPosition('b')).toBe(0);
        savePosition('a', 198, 200);
        expect(loadPosition('a')).toBe(0);
    });
});
