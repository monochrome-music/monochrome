export const MAX_LISTEN_ATTEMPT = 3;
export const MID_PLAY_RETRIES = 3;
export const MID_PLAY_WINDOW_MS = 60_000;
export const SESSION_RENEW_INTERVAL_MS = 60_000;
export const UNAVAILABLE_DEDUPE_MS = 30_000;
export const STALL_TIMEOUT_MS = 12_000;
export const MAX_SKIPS_IN_A_ROW = 5;

export interface MidPlayRecovery {
    id: string;
    count: number;
    pos: number;
    at: number;
}

type RecoveryDecision =
    { retry: false; state: MidPlayRecovery | null } | { retry: true; state: MidPlayRecovery; delayMs: number };

export const decideMidPlayRecovery = (
    state: MidPlayRecovery | null,
    trackId: string,
    position: number,
    now: number
): RecoveryDecision => {
    let rec = state;
    if (!rec || rec.id !== trackId || now - rec.at > MID_PLAY_WINDOW_MS) {
        if (position < 1) return { retry: false, state };
        rec = { id: trackId, count: 0, pos: position, at: now };
    }
    if (rec.count >= MID_PLAY_RETRIES) return { retry: false, state: null };
    const count = rec.count + 1;
    const next = { id: trackId, count, pos: position >= 1 ? position : rec.pos, at: now };
    return { retry: true, state: next, delayMs: 750 * 2 ** (count - 1) };
};

export const nextListenAttempt = (failedAttempt: number | null): number | null => {
    if (failedAttempt === null) return null;
    const attempt = failedAttempt + 1;
    return attempt > MAX_LISTEN_ATTEMPT ? null : attempt;
};

export const failureKey = (listenId: string | null, src: string, trackId: string | null): string | null =>
    listenId || src || trackId;

export const isRetryableMediaError = (code: number | undefined): boolean => code === 2 || code === 4;

export const shouldRenewSession = (lastRenewAt: number, now: number): boolean =>
    now - lastRenewAt > SESSION_RENEW_INTERVAL_MS;

export const isDuplicateUnavailable = (
    last: { id: string; at: number } | null,
    trackId: string,
    now: number
): boolean => !!last && last.id === trackId && now - last.at < UNAVAILABLE_DEDUPE_MS;
