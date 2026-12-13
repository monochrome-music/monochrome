const MAX_CORRECTION_S = 2;
const TOLERANCE_S = 0.05;
const ATTEMPTS = 3;
const SEEKED_TIMEOUT_MS = 650;

export const clampSeekTime = (time: number, duration: number): number => {
    const safe = Number.isFinite(time) ? Math.max(0, time) : 0;
    return Number.isFinite(duration) && duration > 0 ? Math.min(safe, duration) : safe;
};

export const adjustCorrection = (correction: number, target: number, landed: number): number | null => {
    const error = target - landed;
    if (!Number.isFinite(error) || Math.abs(error) <= TOLERANCE_S) return null;
    return Math.max(-MAX_CORRECTION_S, Math.min(MAX_CORRECTION_S, correction + error));
};

const waitForSeeked = (element: HTMLMediaElement): Promise<void> =>
    new Promise((resolve) => {
        const finish = () => {
            clearTimeout(timer);
            element.removeEventListener('seeked', finish);
            resolve();
        };
        const timer = setTimeout(finish, SEEKED_TIMEOUT_MS);
        element.addEventListener('seeked', finish, { once: true });
    });

export class SeekCorrector {
    private trackId: string | null = null;
    private correction = 0;
    private sequence = 0;

    async seek(element: HTMLMediaElement, target: number, trackId: string, isCurrent: () => boolean): Promise<boolean> {
        const sequence = ++this.sequence;
        if (trackId !== this.trackId) {
            this.trackId = trackId;
            this.correction = 0;
        }
        let correction = this.correction;
        for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
            const seeked = waitForSeeked(element);
            element.currentTime = clampSeekTime(target + correction, element.duration);
            await seeked;
            if (sequence !== this.sequence || !isCurrent()) return false;
            const next = adjustCorrection(correction, target, element.currentTime);
            if (next === null) break;
            correction = next;
        }
        this.correction = correction;
        return true;
    }
}
