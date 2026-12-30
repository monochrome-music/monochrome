import {
    clearPlaybackSession,
    ensurePlaybackSession,
    playbackSessionProblem,
    type SessionProblem,
} from '@/engine/api/session';
import { reportPlay } from '@/engine/api/listen-source';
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
        core.listenRetry = { id: track.id, attempt, failed: stream.rid };
        core.preloader.discard(track.id);
        core.setBuffering(true);
        void core.playFromQueue(core.active.currentTime || 0, { gesture: true });
        return true;
    }

    async retryStream(): Promise<void> {
        const core = this.core;
        const src = core.active.currentSrc || core.active.src;
        const { sequence } = core;
        let problem: SessionProblem | null = null;
        if (src && !this.checkingSession) {
            this.checkingSession = true;
            try {
                problem = await playbackSessionProblem(src);
                if (problem === 'rejected' && shouldRenewSession(this.lastRenewAt, Date.now())) {
                    clearPlaybackSession();
                    this.lastRenewAt = Date.now();
                    await ensurePlaybackSession(true);
                    await core.playFromQueue(core.active.currentTime || 0);
                    return;
                }
            } finally {
                this.checkingSession = false;
            }
        }
        if (core.sequence !== sequence) return;
        this.failStream(problem);
    }

    private failStream(problem: SessionProblem | null = null): void {
        const core = this.core;
        if (!problem && (this.recoverMidPlay() || this.failover())) return;
        const key = failureKey(core.stream?.listenId ?? null, core.active.src, core.track?.id ?? null);
        if (key && key === this.lastFailureKey) {
            if (!problem) core.skipUnavailable(core.track);
            return;
        }
        this.lastFailureKey = key;
        reportPlay(core.stream?.rid, { ok: false });
        core.active.pause();
        core.setLoading(false);
        const media = core.active.error;
        core.reportUnavailable(
            core.track,
            media ? { code: media.code, message: media.message, session: problem } : undefined,
            problem
        );
        if (!problem) core.skipUnavailable(core.track);
    }
}
