import { delay } from '@/lib/async';

export const FULL_LAG_S = 1.15;
export const SETTLED_LAG_S = 0.1;
const FROZEN_AFTER_MS = 1500;

export class OutputLag {
    private seconds = FULL_LAG_S;
    private pausedAt: number | null = null;

    get current(): number {
        return this.seconds;
    }

    refill(): void {
        this.seconds = FULL_LAG_S;
        this.pausedAt = null;
    }

    pause(now: number): void {
        this.pausedAt = now;
    }

    play(now: number): void {
        if (this.pausedAt === null) return;
        this.seconds = Math.max(SETTLED_LAG_S, this.seconds - (now - this.pausedAt) / 1000);
        this.pausedAt = null;
    }
}

export const isContextFrozen = async (
    ctx: Pick<AudioContext, 'state' | 'currentTime'>,
    waitMs = FROZEN_AFTER_MS
): Promise<boolean> => {
    const { currentTime, state } = ctx;
    if (state !== 'running' || currentTime === 0) return false;
    await delay(waitMs);
    return ctx.state === 'running' && ctx.currentTime === currentTime;
};
