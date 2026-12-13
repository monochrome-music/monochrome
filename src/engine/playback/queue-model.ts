import type { Track } from '@/engine/types';

export const REPEAT = { OFF: 0, ALL: 1, ONE: 2 } as const;
export type RepeatMode = (typeof REPEAT)[keyof typeof REPEAT];

export interface QueueEntry {
    readonly uid: string;
    readonly track: Track;
}

export interface QueueSnapshot {
    queue: readonly QueueEntry[];
    shuffled: readonly QueueEntry[];
    original: readonly QueueEntry[];
    index: number;
    shuffle: boolean;
    repeat: RepeatMode;
}

type RemoveOutcome = 'kept' | 'play' | 'stop';

let uidCounter = 0;
export const createEntry = (track: Track): QueueEntry => ({ uid: `q${++uidCounter}`, track });

const shuffleInPlace = <T>(items: T[], random: () => number): T[] => {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [items[i], items[j]] = [items[j] as T, items[i] as T];
    }
    return items;
};

export class QueueModel {
    private queue: QueueEntry[] = [];
    private shuffled: QueueEntry[] = [];
    private original: QueueEntry[] = [];
    index = -1;
    shuffle = false;
    repeat: RepeatMode = REPEAT.OFF;

    constructor(private readonly random: () => number = Math.random) {}

    get active(): readonly QueueEntry[] {
        return this.shuffle ? this.shuffled : this.queue;
    }

    get current(): QueueEntry | null {
        return this.active[this.index] ?? null;
    }

    get isLast(): boolean {
        return this.index >= this.active.length - 1;
    }

    snapshot(): QueueSnapshot {
        return {
            queue: [...this.queue],
            shuffled: [...this.shuffled],
            original: [...this.original],
            index: this.index,
            shuffle: this.shuffle,
            repeat: this.repeat,
        };
    }

    restore(state: QueueSnapshot): void {
        this.queue = [...state.queue];
        this.shuffled = [...state.shuffled];
        this.original = [...state.original];
        this.index = state.index;
        this.shuffle = state.shuffle;
        this.repeat = state.repeat;
    }

    set(tracks: readonly Track[], startIndex: number): void {
        this.queue = tracks.map(createEntry);
        this.index = startIndex;
        this.shuffle = false;
    }

    cycleRepeat(): RepeatMode {
        this.repeat = ((this.repeat + 1) % 3) as RepeatMode;
        return this.repeat;
    }

    toggleShuffle(): void {
        this.shuffle = !this.shuffle;
        if (this.shuffle) {
            this.original = [...this.queue];
            const current = this.queue[this.index];
            const rest = [...this.queue];
            if (current && this.index >= 0) rest.splice(this.index, 1);
            shuffleInPlace(rest, this.random);
            this.shuffled = current ? [current, ...rest] : rest;
            this.index = current ? 0 : -1;
            return;
        }
        const current = this.shuffled[this.index];
        this.queue = [...this.original];
        const byUid = this.queue.findIndex((e) => e.uid === current?.uid);
        this.index = byUid !== -1 ? byUid : this.queue.findIndex((e) => e.track.id === current?.track.id);
    }

    add(tracks: readonly Track[], hasCurrentTrack: boolean): boolean {
        const entries = tracks.map(createEntry);
        this.queue.push(...entries);
        if (this.shuffle) {
            this.shuffled.push(...entries);
            this.original.push(...entries);
        }
        if (hasCurrentTrack && this.index !== -1) return false;
        this.index = this.active.length - entries.length;
        return true;
    }

    addNext(tracks: readonly Track[]): void {
        const entries = tracks.map(createEntry);
        const list = this.shuffle ? this.shuffled : this.queue;
        list.splice(this.index + 1, 0, ...entries);
        if (!this.shuffle) return;
        const current = this.shuffled[this.index];
        const originalIndex = current ? this.original.findIndex((e) => e.uid === current.uid) : -1;
        if (originalIndex !== -1) this.original.splice(originalIndex + 1, 0, ...entries);
        else this.original.push(...entries);
    }

    remove(index: number): RemoveOutcome {
        const list = this.shuffle ? this.shuffled : this.queue;
        if (index < 0 || index >= list.length) return 'kept';
        const removingCurrent = index === this.index;
        if (index < this.index) this.index--;
        const [removed] = list.splice(index, 1);
        if (this.shuffle && removed) {
            const originalIndex = this.original.findIndex((e) => e.uid === removed.uid);
            if (originalIndex !== -1) this.original.splice(originalIndex, 1);
        }
        if (!removingCurrent) return 'kept';
        if (this.index < list.length) return 'play';
        this.index = -1;
        return 'stop';
    }

    move(from: number, to: number): void {
        const list = this.shuffle ? this.shuffled : this.queue;
        if (from < 0 || from >= list.length || to < 0 || to >= list.length) return;
        const [entry] = list.splice(from, 1);
        if (!entry) return;
        list.splice(to, 0, entry);
        if (this.index === from) this.index = to;
        else if (from < this.index && to >= this.index) this.index--;
        else if (from > this.index && to <= this.index) this.index++;
    }

    clear(current: QueueEntry | null): void {
        if (!current) {
            this.wipe();
            return;
        }
        this.queue = [current];
        this.shuffled = this.shuffle ? [current] : [];
        this.original = this.shuffle ? [current] : [];
        this.index = 0;
    }

    wipe(): void {
        this.queue = [];
        this.shuffled = [];
        this.original = [];
        this.index = -1;
    }

    peekNext(): QueueEntry | null {
        const list = this.active;
        if (this.index === -1 || !list.length) return null;
        return list[this.index + 1] ?? (this.repeat === REPEAT.ALL ? (list[0] ?? null) : null);
    }

    findPlayable(isPlayable: (track: Track) => boolean): { index: number; entry: QueueEntry } | null {
        const list = this.active;
        if (list.length < 2 || this.repeat === REPEAT.ONE) return null;
        let index = this.index + 1;
        if (index >= list.length) {
            if (this.repeat !== REPEAT.ALL) return null;
            index = 0;
        }
        for (let checked = 0; checked < list.length; checked++) {
            const entry = list[index];
            if (entry && isPlayable(entry.track)) return { index, entry };
            index = (index + 1) % list.length;
        }
        return null;
    }
}
