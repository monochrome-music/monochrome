// Playback session: one Cloudflare Turnstile check per session unlocks the audio
// backends for a few hours. Stream URLs carry the session as `?s=`.

const TURNSTILE_SITE_KEY = '0x4AAAAAAGmew3RJQYpSCpQZ';
const SESSION_ENDPOINT = 'https://apiv2.monochrome.st/session';
const PROTECTED_HOSTS = new Set([
    'apiv2.monochrome.st',
    'apiv2n2.monochrome.st',
    'search-api.monochrome.st',
    'tracks.monochrome.st',
    'senl.monochrome.st',
]);
const STORAGE_KEY = 'playback-session';
const RENEW_MARGIN_SECS = 30 * 60;

let current = load();
let pending = null;

function load() {
    try {
        const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        return v && typeof v.session === 'string' && typeof v.expires === 'number' ? v : null;
    } catch {
        return null;
    }
}

function nowSecs() {
    return Math.floor(Date.now() / 1000);
}

function isFresh(s) {
    return !!s && s.expires - RENEW_MARGIN_SECS > nowSecs();
}

function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
        script.onerror = () => reject(new Error('turnstile failed to load'));
        document.head.appendChild(script);
    });
}

const CHALLENGE_ORIGIN = 'https://monochrome.st';

function needsFramedChallenge() {
    return !/^https?:$/.test(location.protocol) || location.hostname === 'tauri.localhost';
}

function challengeBox() {
    const box = document.createElement('div');
    box.className = 'playback-session-challenge';
    box.style.cssText =
        'position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:100000;display:none;' +
        'padding:12px;border-radius:12px;background:var(--card,#111);border:1px solid var(--border,#333);' +
        'box-shadow:0 8px 30px rgba(0,0,0,.5);text-align:center;font-size:.85rem;color:var(--foreground,#fff)';
    box.innerHTML = '<div style="margin-bottom:8px">Quick check before playback</div><div></div>';
    document.body.appendChild(box);
    return box;
}

async function solveFramedChallenge() {
    const box = challengeBox();
    const frame = document.createElement('iframe');
    frame.src = `${CHALLENGE_ORIGIN}/challenge`;
    frame.title = 'Playback check';
    frame.style.cssText = 'display:block;width:300px;height:65px;border:0;background:transparent';
    box.lastElementChild.appendChild(frame);
    let onMessage;
    let timer;
    try {
        return await new Promise((resolve, reject) => {
            timer = setTimeout(() => reject(new Error('challenge timed out')), 45000);
            onMessage = (e) => {
                if (e.origin !== CHALLENGE_ORIGIN) return;
                const d = e.data;
                if (!d || d.type !== 'monochrome-challenge') return;
                if (d.state === 'interactive') box.style.display = 'block';
                else if (d.state === 'idle') box.style.display = 'none';
                else if (d.state === 'done' && typeof d.token === 'string') resolve(d.token);
                else if (d.state === 'error') reject(new Error('challenge error'));
            };
            window.addEventListener('message', onMessage);
        });
    } finally {
        clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        box.remove();
    }
}

async function solveChallenge() {
    if (needsFramedChallenge()) return solveFramedChallenge();
    const turnstile = await loadTurnstile();
    const box = challengeBox();

    let widgetId;
    let timer;
    try {
        return await new Promise((resolve, reject) => {
            timer = setTimeout(() => reject(new Error('challenge timed out')), 45000);
            widgetId = turnstile.render(box.lastElementChild, {
                sitekey: TURNSTILE_SITE_KEY,
                appearance: 'interaction-only',
                'before-interactive-callback': () => (box.style.display = 'block'),
                'after-interactive-callback': () => (box.style.display = 'none'),
                callback: (token) => resolve(token),
                'error-callback': () => reject(new Error('challenge error')),
                'timeout-callback': () => turnstile.reset(widgetId),
            });
        });
    } finally {
        clearTimeout(timer);
        try {
            if (widgetId !== undefined) turnstile.remove(widgetId);
        } catch {
            /* already gone */
        }
        box.remove();
    }
}

async function createSession() {
    const token = await solveChallenge();
    const res = await fetch(SESSION_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
    });
    if (!res.ok) throw new Error(`session request failed: ${res.status}`);
    const data = await res.json();
    const session = String(data.session || '');
    // An empty session means the backend isn't enforcing yet; check again in a bit.
    const expires = session ? Number(data.expires) || 0 : nowSecs() + RENEW_MARGIN_SECS + 600;
    current = { session, expires };
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
        /* storage full or blocked: keep it in memory */
    }
    return current;
}

/** Makes sure a valid session exists (solving the challenge once if needed). */
let lastFailure = 0;

export async function ensurePlaybackSession() {
    if (isFresh(current)) return current;
    // After a failed challenge, don't re-prompt on every request; the backend decides with a 401.
    if (Date.now() - lastFailure < 30000) return current;
    if (!pending) {
        pending = createSession()
            .catch((err) => {
                lastFailure = Date.now();
                console.warn('[playback-session]', err);
                return current;
            })
            .finally(() => {
                pending = null;
            });
    }
    return pending;
}

/** Drops the stored session, e.g. after the backend rejected it. */
export function clearPlaybackSession() {
    current = null;
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch {
        /* ignore */
    }
}

/** Adds (or replaces) the session param on URLs for the protected audio backends. */
export function withPlaybackSession(url) {
    if (!url || !current?.session) return url;
    try {
        const u = new URL(url);
        if (!PROTECTED_HOSTS.has(u.hostname)) return url;
        u.searchParams.set('s', current.session);
        return u.toString();
    } catch {
        return url;
    }
}

/** True if the backend rejects this URL's session (stale key, expired, missing). */
export async function isPlaybackSessionRejected(url) {
    try {
        const u = new URL(url);
        if (!PROTECTED_HOSTS.has(u.hostname)) return false;
        const res = await fetch(url, { headers: { Range: 'bytes=0-0' } });
        return res.status === 401;
    } catch {
        return false;
    }
}
