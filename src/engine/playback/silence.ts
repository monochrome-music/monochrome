import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Track } from '@/engine/types';
import { loadWaveform } from './waveform';

interface SilenceBoundaries {
    leading: number;
    trailingStart: number;
    hasTrailing: boolean;
}

const SILENCE_THRESHOLD = 5 / 255;
const MIN_TRAILING_S = 0.5;
export const MIN_LEADING_S = 0.5;

export const silenceBoundaries = (
    peaks: ArrayLike<number>,
    duration: number,
    threshold = SILENCE_THRESHOLD
): SilenceBoundaries => {
    const length = peaks.length;
    const none = { leading: 0, trailingStart: duration, hasTrailing: false };
    if (!length || !(duration > 0)) return none;
    let first = -1;
    let last = -1;
    for (let i = 0; i < length; i++) {
        if ((peaks[i] ?? 0) <= threshold) continue;
        if (first < 0) first = i;
        last = i;
    }
    if (first < 0) return none;
    const leading = (first / length) * duration;
    const trailingStart = ((last + 1) / length) * duration;
    return { leading, trailingStart, hasTrailing: duration - trailingStart > MIN_TRAILING_S };
};

export class SilenceTracker {
    private trackId: string | null = null;
    private boundaries: SilenceBoundaries | null = null;
    skipped = false;

    get enabled(): boolean {
        return getSetting(SETTINGS.silenceRemoval);
    }

    current(track: Track | null): SilenceBoundaries | null {
        return track && track.id === this.trackId ? this.boundaries : null;
    }

    load(track: Track): void {
        this.skipped = false;
        if (track.id === this.trackId) return;
        this.trackId = track.id;
        this.boundaries = null;
        if (!this.enabled || !getSetting(SETTINGS.waveformSeekbar) || !(track.duration > 0)) return;
        void loadWaveform(track).then((peaks) => {
            if (peaks && this.trackId === track.id) this.boundaries = silenceBoundaries(peaks, track.duration);
        });
    }
}
