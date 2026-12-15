import { TRACKS_API_BASE_URL, tracksStreamerAPI } from './tracks-api.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STORE = 'cover-heal-v1';
const MISS_TTL = 6 * 3600 * 1000;
const MAX_ENTRIES = 3000;
const COVER_CLASS = /cover|card-image|artwork|media-row-image/i;
const RETRY_DELAYS = [1000, 4000];
const WAKE_GAP_MS = 20000;

export const COVER_PLACEHOLDER = '/images/cover_placeholder.svg';

export const isLegacyCover = (id) => typeof id === 'string' && UUID.test(id);

export function legacyCoverUrl(id, size = '320') {
    const px = Math.max(80, Math.min(1280, parseInt(size, 10) || 320));
    return `${TRACKS_API_BASE_URL}/proxy/l/${id.toLowerCase()}/${px}`;
}

const norm = (s) =>
    String(s || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s*[([].*?[)\]]\s*/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

export function coverQuery(item) {
    if (!item || typeof item !== 'object') return '';
    const artist =
        item.artist?.name ||
        item.artists?.[0]?.name ||
        item.album?.artist?.name ||
        (typeof item.artist === 'string' ? item.artist : '') ||
        '';
    const album = item.album?.title || (item.type === 'album' || item.numberOfTracks ? item.title : '') || '';
    const title = album ? '' : item.title || '';
    const parts = [artist, album || title].map((s) => String(s).trim()).filter(Boolean);
    if (parts.length < 2) return '';
    return `${album ? 'a' : 't'}\u0001${parts.join('\u0001')}`;
}

let memo = null;
function load() {
    if (memo) return memo;
    try {
        memo = new Map(Object.entries(JSON.parse(localStorage.getItem(STORE) || '{}')));
    } catch {
        memo = new Map();
    }
    return memo;
}

let saveTimer = 0;
function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        const m = load();
        while (m.size > MAX_ENTRIES) m.delete(m.keys().next().value);
        try {
            localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(m)));
        } catch {
            m.clear();
        }
    }, 500);
}

function overlap(a, b) {
    const x = new Set(norm(a).split(' ').filter(Boolean));
    const y = norm(b).split(' ').filter(Boolean);
    if (!x.size || !y.length) return 0;
    return y.filter((w) => x.has(w)).length / Math.max(x.size, y.length);
}

function best(items, artist, name, pick) {
    let top = null;
    let score = 0;
    for (const it of items || []) {
        const cover = pick(it);
        if (!cover) continue;
        const a = it.artist?.name || it.artists?.[0]?.name || '';
        const s = overlap(name, it.title) * 2 + overlap(artist, a);
        if (s > score) {
            score = s;
            top = cover;
        }
    }
    return score >= 1.5 ? top : null;
}

const inflight = new Map();
const queue = [];
let active = 0;

function schedule(fn) {
    return new Promise((resolve) => {
        queue.push(() => fn().then(resolve, () => resolve(null)));
        pump();
    });
}

function pump() {
    while (active < 2 && queue.length) {
        active++;
        queue
            .shift()()
            .finally(() => {
                active--;
                pump();
            });
    }
}

export function knownCover(query) {
    const hit = query && load().get(query);
    return hit && hit.u ? hit.u : null;
}

export function findCover(query) {
    if (!query) return Promise.resolve(null);
    const m = load();
    const hit = m.get(query);
    if (hit && (hit.u || Date.now() - hit.t < MISS_TTL)) return Promise.resolve(hit.u || null);
    if (inflight.has(query)) return inflight.get(query);
    const [kind, artist, name] = query.split('\u0001');
    const p = schedule(async () => {
        const q = `${artist} ${name}`;
        const cover =
            kind === 'a'
                ? best((await tracksStreamerAPI.searchAlbums(q, { limit: 8 })).items, artist, name, (r) => r.cover)
                : best(
                      (await tracksStreamerAPI.searchTracks(q, { limit: 8 })).items,
                      artist,
                      name,
                      (t) => t.album?.cover || t.cover
                  );
        const url = cover && /^https?:/.test(cover) ? cover : null;
        m.delete(query);
        m.set(query, url ? { u: url } : { t: Date.now() });
        save();
        return url;
    }).finally(() => inflight.delete(query));
    inflight.set(query, p);
    return p;
}

export function coverQueryAttr(item) {
    const q = coverQuery(item);
    return q ? ` data-cover-q="${q.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"` : '';
}

function placeholder(img, original) {
    delete img.dataset.coverStage;
    delete img.dataset.coverRetry;
    if (original && !original.endsWith(COVER_PLACEHOLDER)) img.dataset.coverSrc = original;
    img.removeAttribute('srcset');
    img.classList.add('cover-missing');
    img.src = COVER_PLACEHOLDER;
}

function onCoverError(e) {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (
        !img.dataset.coverQ &&
        !COVER_CLASS.test(img.className) &&
        !img.id.includes('cover') &&
        img.referrerPolicy !== 'no-referrer'
    )
        return;
    const src = img.getAttribute('src') || '';
    if (!src || src.endsWith(COVER_PLACEHOLDER)) return;
    img.onerror = null;
    const stage = img.dataset.coverStage || '';
    const original = img.dataset.coverSrc || src;
    if (stage === 'wake') {
        placeholder(img, original);
        return;
    }
    if (!stage && img.hasAttribute('crossorigin') && !src.startsWith('blob:')) {
        img.dataset.coverStage = 'cors';
        img.removeAttribute('crossorigin');
        img.removeAttribute('srcset');
        img.src = src;
        return;
    }
    const tries = Number(img.dataset.coverRetry || 0);
    if ((!stage || stage === 'cors' || stage === 'retry') && tries < RETRY_DELAYS.length && /^https?:/.test(src)) {
        img.dataset.coverStage = 'retry';
        img.dataset.coverRetry = String(tries + 1);
        img.dataset.coverSrc = original;
        setTimeout(() => {
            if (img.getAttribute('src') !== src || !img.isConnected) return;
            img.removeAttribute('src');
            img.src = src;
        }, RETRY_DELAYS[tries]);
        return;
    }
    const query = img.dataset.coverQ || img.closest('[data-cover-q]')?.dataset.coverQ;
    if (stage !== 'heal' && query) {
        img.dataset.coverStage = 'heal';
        img.removeAttribute('srcset');
        findCover(query).then((url) => {
            if (img.getAttribute('src') !== src) return;
            if (url && url !== src) {
                img.src = url;
                img.dispatchEvent(new CustomEvent('cover-healed', { bubbles: true, detail: { url } }));
            } else placeholder(img, original);
        });
        return;
    }
    placeholder(img, original);
}

let lastWake = 0;
function retryMissing() {
    if (document.visibilityState === 'hidden' || !navigator.onLine) return;
    const now = Date.now();
    if (now - lastWake < WAKE_GAP_MS) return;
    lastWake = now;
    for (const img of document.querySelectorAll('img.cover-missing[data-cover-src]')) {
        if (!img.isConnected) continue;
        img.dataset.coverStage = 'wake';
        img.src = img.dataset.coverSrc;
    }
}

let installed = false;
export function installCoverRecovery() {
    if (installed) return;
    installed = true;
    document.addEventListener('error', onCoverError, true);
    document.addEventListener(
        'load',
        (e) => {
            const img = e.target;
            if (!(img instanceof HTMLImageElement)) return;
            const src = img.getAttribute('src') || '';
            if (!src.endsWith(COVER_PLACEHOLDER)) {
                if (img.dataset.coverStage) delete img.dataset.coverStage;
                delete img.dataset.coverRetry;
                delete img.dataset.coverSrc;
                img.classList.remove('cover-missing');
                return;
            }
            const query = img.dataset.coverQ;
            if (!query || img.dataset.coverTried === query) return;
            img.dataset.coverTried = query;
            findCover(query).then((url) => {
                if (url && img.getAttribute('src') === src && img.dataset.coverQ === query) {
                    img.src = url;
                    img.dispatchEvent(new CustomEvent('cover-healed', { bubbles: true, detail: { url } }));
                }
            });
        },
        true
    );
    window.addEventListener('online', retryMissing);
    window.addEventListener('pageshow', retryMissing);
    document.addEventListener('visibilitychange', retryMissing);
}
