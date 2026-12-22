import { create } from 'zustand';
import {
    downloadManager,
    enqueueBulkDownload,
    enqueueTrackDownload,
    getDownloadSettings,
    loadDownloadSettings,
    subscribeDownloadSettings,
    updateDownloadSettings,
    cleanSpool,
    type BulkPlan,
    type DownloadJob,
    type DownloadQuality,
    type DownloadSettings,
} from '@/engine/downloads';
import type { Track } from '@/engine/types';
import { isAbortError } from '@/lib/async';
import { errorMessage } from '@/lib/error';

interface DownloadsState {
    jobs: readonly DownloadJob[];
    settings: DownloadSettings;
    settingsLoaded: boolean;
    lastError: string | null;
    downloadTrack: (track: Track, quality?: DownloadQuality) => Promise<string | null>;
    downloadCollection: (
        plan: BulkPlan,
        options?: { quality?: DownloadQuality; cover?: string | null }
    ) => Promise<string | null>;
    cancel: (id: string) => void;
    retry: (id: string) => void;
    remove: (id: string) => void;
    clearFinished: () => void;
    updateSettings: (patch: Partial<DownloadSettings>) => Promise<void>;
    dismissError: () => void;
}

export const useDownloads = create<DownloadsState>((set) => {
    const guard = async (start: () => Promise<string | null>): Promise<string | null> => {
        try {
            return await start();
        } catch (error) {
            if (!isAbortError(error)) set({ lastError: errorMessage(error) });
            return null;
        }
    };
    return {
        jobs: downloadManager.snapshot(),
        settings: getDownloadSettings(),
        settingsLoaded: false,
        lastError: null,
        downloadTrack: (track, quality) => guard(() => enqueueTrackDownload(track, quality)),
        downloadCollection: (plan, options) => guard(() => enqueueBulkDownload(plan, options)),
        cancel: (id) => downloadManager.cancel(id),
        retry: (id) => downloadManager.retry(id),
        remove: (id) => downloadManager.remove(id),
        clearFinished: () => downloadManager.clearFinished(),
        updateSettings: (patch) => updateDownloadSettings(patch),
        dismissError: () => set({ lastError: null }),
    };
});

downloadManager.subscribe((jobs) => useDownloads.setState({ jobs }));
subscribeDownloadSettings((settings) => useDownloads.setState({ settings }));
void cleanSpool();
void loadDownloadSettings().then(() => useDownloads.setState({ settingsLoaded: true }));
