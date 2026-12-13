import { isIos, isSafari } from '@/engine/audio/platform';
import type { PlayerCore } from './core';
import { clampSeekTime, SeekCorrector } from './seek-correction';

export class Seeker {
    private readonly corrector = new SeekCorrector();
    private resumeAfterSeek = false;

    constructor(private readonly core: PlayerCore) {}

    seek(seconds: number, resume: boolean): void {
        const core = this.core;
        const element = core.active;
        const requested = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
        const track = core.track;
        if (track && !(element.src || element.currentSrc)) core.resumePosition = requested;
        if ((isSafari || isIos) && track && core.stream?.listenId) {
            this.resumeAfterSeek ||= resume || !element.paused;
            element.pause();
            const isCurrent = () => core.active === element && core.track === track;
            void this.corrector.seek(element, requested, track.id, isCurrent).then((current) => {
                if (!current) {
                    if (!isCurrent()) this.resumeAfterSeek = false;
                    return;
                }
                core.updatePosition();
                if (this.resumeAfterSeek) void core.safePlay(element);
                this.resumeAfterSeek = false;
            });
            return;
        }
        element.currentTime = clampSeekTime(requested, element.duration);
        core.updatePosition();
        if (resume) void core.safePlay();
    }
}
