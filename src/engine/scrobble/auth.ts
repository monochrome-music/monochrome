import { delay } from '@/lib/async';
import type { Audioscrobbler } from './audioscrobbler';
import type { ScrobbleSession } from './settings';

const POLL_INTERVAL_MS = 2000;

class AuthTimeoutError extends Error {
    constructor(service: string) {
        super(`${service} authorization timed out`);
        this.name = 'AuthTimeoutError';
    }
}

interface AuthPollOptions {
    signal?: AbortSignal;
    intervalMs?: number;
    attempts?: number;
}

export const awaitAuthorization = async (
    service: Audioscrobbler,
    token: string,
    { signal, intervalMs = POLL_INTERVAL_MS, attempts = service.config.authAttempts }: AuthPollOptions = {}
): Promise<ScrobbleSession> => {
    for (let attempt = 0; attempt < attempts; attempt++) {
        await delay(intervalMs);
        signal?.throwIfAborted();
        try {
            return await service.completeAuth(token);
        } catch {
            signal?.throwIfAborted();
        }
    }
    throw new AuthTimeoutError(service.name);
};
