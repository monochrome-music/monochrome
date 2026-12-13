export type TrackProgress =
    | { phase: 'resolving' }
    | { phase: 'downloading'; receivedBytes: number; totalBytes: number | null }
    | { phase: 'converting'; percent: number | null; message?: string }
    | { phase: 'tagging' };

export type TrackProgressListener = (progress: TrackProgress) => void;

export const progressFraction = (progress: TrackProgress): number | null => {
    if (progress.phase === 'downloading') {
        return progress.totalBytes ? Math.min(progress.receivedBytes / progress.totalBytes, 1) : null;
    }
    if (progress.phase === 'converting') return progress.percent === null ? null : progress.percent / 100;
    return null;
};

export interface JobTrack {
    id: number;
    title: string;
    phase: TrackProgress['phase'];
    fraction: number;
}
