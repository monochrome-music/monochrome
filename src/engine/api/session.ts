import { API_ROOT } from './http';

const TURNSTILE_SITE_KEY = '0x4AAAAAAGmew3RJQYpSCpQZ';
export const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

const SESSION_ENDPOINT = `${API_ROOT}/session`;
const PROTECTED_HOSTS = new Set([
    'apiv2.monochrome.st',
    'apiv2n2.monochrome.st',
    'search-api.monochrome.st',
    'tracks.monochrome.st',
    'senl.monochrome.st',
]);
const STORAGE_KEY = 'playback-session';
const RENEW_MARGIN_SECS = 30 * 60;
const EMPTY_SESSION_GRACE_SECS = 600;
const FAILURE_COOLDOWN_MS = 30_000;

interface PlaybackSession {
    session: string;
    expires: number;
}

export type ChallengeSolver = (siteKey: string) => Promise<string>;

const load = (): PlaybackSession | null => {
    try {
        const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (!value || typeof value !== 'object') return null;
        const { session, expires } = value as Partial<PlaybackSession>;
        return typeof session === 'string' && typeof expires === 'number' ? { session, expires } : null;
    } catch {
        return null;
    }
};

let current: PlaybackSession | null = load();
let pending: Promise<PlaybackSession | null> | null = null;
let lastFailure = 0;
let solver: ChallengeSolver | null = null;

const nowSecs = () => Math.floor(Date.now() / 1000);
const isFresh = (s: PlaybackSession | null) => !!s && s.expires - RENEW_MARGIN_SECS > nowSecs();

export const registerChallengeSolver = (next: ChallengeSolver | null): void => {
    solver = next;
};

const ACCESS_KEY: string = import.meta.env.VITE_PLAYBACK_KEY ?? '';

const createSession = async (solve: ChallengeSolver | null): Promise<PlaybackSession> => {
    const body = ACCESS_KEY || !solve ? { key: ACCESS_KEY } : { token: await solve(TURNSTILE_SITE_KEY) };
    const response = await fetch(SESSION_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`session request failed: ${response.status}`);
    const data = (await response.json()) as { session?: unknown; expires?: unknown };
    const session = String(data.session || '');
    const expires = session ? Number(data.expires) || 0 : nowSecs() + RENEW_MARGIN_SECS + EMPTY_SESSION_GRACE_SECS;
    current = { session, expires };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
        localStorage.removeItem(STORAGE_KEY);
    }
    return current;
};

export const ensurePlaybackSession = async (force = false): Promise<PlaybackSession | null> => {
    if (isFresh(current) || (!solver && !ACCESS_KEY)) return current;
    if (!force && Date.now() - lastFailure < FAILURE_COOLDOWN_MS) return current;
    pending ??= createSession(solver)
        .catch(() => {
            lastFailure = Date.now();
            return current;
        })
        .finally(() => {
            pending = null;
        });
    return pending;
};

export const clearPlaybackSession = (): void => {
    current = null;
    localStorage.removeItem(STORAGE_KEY);
};

const isProtected = (url: URL) => PROTECTED_HOSTS.has(url.hostname);

export const withPlaybackSession = (url: string): string => {
    if (!url || !current?.session) return url;
    try {
        const parsed = new URL(url);
        if (!isProtected(parsed)) return url;
        parsed.searchParams.set('s', current.session);
        return parsed.toString();
    } catch {
        return url;
    }
};

export type SessionProblem = 'rejected' | 'limited';

export const playbackSessionProblem = async (url: string): Promise<SessionProblem | null> => {
    try {
        if (!isProtected(new URL(url))) return null;
        const response = await fetch(url, { headers: { Range: 'bytes=0-0' } });
        if (response.status === 401) return 'rejected';
        if (response.status === 429) return 'limited';
        return null;
    } catch {
        return null;
    }
};
