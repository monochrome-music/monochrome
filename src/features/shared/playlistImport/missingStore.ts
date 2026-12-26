import { create } from 'zustand';
import type { MissingTrack } from '@/engine/import';
import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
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
    if (outcome.partial)
        toast(
            i18n.t('shared.import.link.partial', { amount: outcome.partial.count, service: outcome.partial.service })
        );
    if (outcome.failed) toast.error(i18n.t('shared.import.lookupFailed', { failed: formatNumber(outcome.failed) }));
    if (outcome.missing.length) showMissingTracks(playlistName, outcome.missing);
};
