import { create } from 'zustand';
import type { MissingTrack } from '@/engine/import';
import { toast } from '@/ui';
import type { ImportOutcome } from './runImport';

interface MissingImport {
    playlistName: string;
    tracks: readonly MissingTrack[];
}

export const useMissingImport = create<{ current: MissingImport | null }>()(() => ({ current: null }));

const showMissingTracks = (playlistName: string, tracks: readonly MissingTrack[]): void =>
    useMissingImport.setState({ current: { playlistName, tracks } });

export const closeMissingTracks = (): void => useMissingImport.setState({ current: null });

export const reportImport = (playlistName: string, outcome: ImportOutcome): void => {
    if (outcome.librarySummary) toast(outcome.librarySummary);
    if (outcome.missing.length) showMissingTracks(playlistName, outcome.missing);
};
