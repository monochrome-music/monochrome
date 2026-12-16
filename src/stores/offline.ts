import { create } from 'zustand';
import { offlineSnapshot, subscribeOffline, type OfflineSnapshot } from '@/engine/offline/library';
import { isCollectionSaved } from '@/engine/offline/model';
import type { StreamProbe } from '@/engine/types';

type OfflineStatus = 'saved' | 'pending' | null;

export const useOffline = create<OfflineSnapshot>(offlineSnapshot);

subscribeOffline(() => useOffline.setState(offlineSnapshot()));

const offlineStatus = (state: OfflineSnapshot, id: string): OfflineStatus => {
    if (state.saved.has(id)) return 'saved';
    return state.pending.has(id) ? 'pending' : null;
};

export const collectionOffline = (state: OfflineSnapshot, key: string): boolean =>
    isCollectionSaved(state.collections.get(key), state.saved);

export const useOfflineProbe = (id: string): StreamProbe | null => useOffline((state) => state.probes.get(id) ?? null);

export const useOfflineStatus = (id: string): OfflineStatus => useOffline((state) => offlineStatus(state, id));

export const useCollectionOffline = (key: string): boolean => useOffline((state) => collectionOffline(state, key));
