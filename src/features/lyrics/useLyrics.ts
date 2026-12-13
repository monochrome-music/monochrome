import { useSyncExternalStore } from 'react';
import { fetchLyrics, LYRICS_SETTINGS, type LyricsData } from '@/engine/lyrics';
import { getSetting, subscribeSetting } from '@/engine/storage/settings';
import type { Track } from '@/engine/types';
import { useQuery } from '@/features/shared';

const subscribeRomaji = (listener: () => void) => subscribeSetting(LYRICS_SETTINGS.romajiMode, listener);

export const useRomajiMode = (): boolean =>
    useSyncExternalStore(subscribeRomaji, () => getSetting(LYRICS_SETTINGS.romajiMode));

export const useLyricsData = (track: Track): LyricsData | null | undefined =>
    useQuery(`lyrics:${track.id}`, (signal) => fetchLyrics(track, { signal })).data;
