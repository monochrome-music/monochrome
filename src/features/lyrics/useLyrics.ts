import { useSyncExternalStore } from 'react';
import {
    fetchLyrics,
    LYRICS_PROVIDER_ORDER,
    LYRICS_SETTINGS,
    providerPrefsKey,
    type LyricsData,
} from '@/engine/lyrics';
import { getSetting, subscribeSetting } from '@/engine/storage/settings';
import type { Track } from '@/engine/types';
import { useQuery } from '@/features/shared';

const subscribeRomaji = (listener: () => void) => subscribeSetting(LYRICS_SETTINGS.romajiMode, listener);

export const useRomajiMode = (): boolean =>
    useSyncExternalStore(subscribeRomaji, () => getSetting(LYRICS_SETTINGS.romajiMode));

const subscribeProviders = (listener: () => void) => subscribeSetting(LYRICS_PROVIDER_ORDER, listener);

export const useProviderPrefs = (): string => useSyncExternalStore(subscribeProviders, providerPrefsKey);

export const useLyricsData = (track: Track): LyricsData | null | undefined => {
    const providers = useProviderPrefs();
    return useQuery(`lyrics:${track.id}:${providers}`, (signal) => fetchLyrics(track, { signal })).data;
};
