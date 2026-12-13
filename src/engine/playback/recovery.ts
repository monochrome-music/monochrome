import { clearPlaybackSession, isPlaybackSessionRejected } from '@/engine/api/session';
import type { PlayerCore } from './core';
import { decideMidPlayRecovery, failureKey, nextListenAttempt, shouldRenewSession } from './failover';

export class Recovery {
    private lastRenewAt = 0;
    private checkingSession = false;
    private lastFailureKey: string | null = null;

    constructor(private readonly core: PlayerCore) {}

    recoverMidPlay(): boolean {
        const core = this.core;
        const track = core.track;
        if (!track) return false;
        const decision = decideMidPlayRecovery(
            core.midPlayRecovery,
            track.id,
            core.active.currentTime || 0,
            Date.now()
        );
        core.midPlayRecovery = decision.state;
        if (!decision.retry) return false;
        const rec = decision.state;
        core.setBuffering(true);
        setTimeout(() => {
            if (core.track?.id === track.id && core.midPlayRecovery === rec) void core.playFromQueue(rec.pos);
        }, decision.delayMs);
        return true;
    }

    failover(): boolean {
        const core = this.core;
        const track = core.track;
        const stream = core.stream;
        if (!track || !stream?.listenId) return false;
        const attempt = nextListenAttempt(stream.attempt);
        if (attempt === null) return false;
        core.listenRetry = { id: track.id, attempt };
        core.preloader.discard(track.id);
        core.setBuffering(true);
        void core.playFromQueue(core.active.currentTime || 0, { gesture: true });
        return true;
    }

    async retryStream(): Promise<void> {
        const core = this.core;
        const src = core.active.currentSrc || core.active.src;
        const now = Date.now();
        if (src && !this.checkingSession && shouldRenewSession(this.lastRenewAt, now)) {
            this.checkingSession = true;
            try {
                if (await isPlaybackSessionRejected(src)) {
                    clearPlaybackSession();
                    this.lastRenewAt = Date.now();
                    await core.playFromQueue(core.active.currentTime || 0);
                    return;
                }
            } finally {
                this.checkingSession = false;
            }
        }
        this.failStream();
    }

    private failStream(): void {
        const core = this.core;
        if (this.recoverMidPlay() || this.failover()) return;
        const key = failureKey(core.stream?.listenId ?? null, core.active.src, core.track?.id ?? null);
        if (key && key === this.lastFailureKey) return;
        this.lastFailureKey = key;
        core.active.pause();
        core.setLoading(false);
        const media = core.active.error;
        core.reportUnavailable(core.track, media ? { code: media.code, message: media.message } : undefined);
    }
}
