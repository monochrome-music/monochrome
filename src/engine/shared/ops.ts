import type { Id, Track } from '../types';
import type { StoredTrack } from '../storage/stored';
import { encodeTrack } from '../storage/wire';

export type SharedOp =
    | { op: 'add'; tracks: StoredTrack[] }
    | { op: 'remove'; ids: Id[] }
    | { op: 'move'; id: Id; before: Id | null }
    | { op: 'edit'; name?: string; description?: string; cover?: string; isPublic?: boolean };

const longestRun = (positions: readonly number[]): Set<number> => {
    const tails: number[] = [];
    const previous: number[] = [];
    positions.forEach((position, index) => {
        let low = 0;
        let high = tails.length;
        while (low < high) {
            const mid = (low + high) >> 1;
            if (positions[tails[mid]!]! < position) low = mid + 1;
            else high = mid;
        }
        previous[index] = low ? tails[low - 1]! : -1;
        tails[low] = index;
    });
    const kept = new Set<number>();
    for (let index = tails.at(-1) ?? -1; index >= 0; index = previous[index]!) kept.add(index);
    return kept;
};

export const diffTracks = (from: readonly Track[], to: readonly Track[]): SharedOp[] => {
    const known = new Set(from.map((track) => track.id));
    const wanted = new Set(to.map((track) => track.id));
    const target = to.filter((track) => wanted.delete(track.id));
    const keep = new Set(target.map((track) => track.id));
    const removed = from.filter((track) => !keep.has(track.id)).map((track) => track.id);
    const added = target.filter((track) => !known.has(track.id));

    const order = new Map<Id, number>();
    for (const track of [...from.filter((item) => keep.has(item.id)), ...added])
        if (!order.has(track.id)) order.set(track.id, order.size);
    const still = longestRun(target.map((track) => order.get(track.id)!));
    const moves = target.flatMap((track, index): SharedOp[] =>
        still.has(index) ? [] : [{ op: 'move', id: track.id, before: target[index + 1]?.id ?? null }]
    );
    return [
        ...(removed.length ? [{ op: 'remove' as const, ids: removed }] : []),
        ...(added.length ? [{ op: 'add' as const, tracks: added.map(encodeTrack) }] : []),
        ...moves.reverse(),
    ];
};
