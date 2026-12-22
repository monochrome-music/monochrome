const BUDGET = 45;
const SRC_TTL = 6 * 60 * 60 * 1000;
const MIN_RUN_GAP = 20 * 1000;
const FETCH_TIMEOUT = 8 * 1000;
// The genres of https://api.deezer.com/genre. A new genre costs up to 45 requests and a stored record, so callers
// cannot make up their own. The app builds the page itself for a genre that is missing here.
const GENRES = new Set([
    0, 2, 16, 75, 81, 85, 95, 98, 106, 113, 116, 129, 132, 144, 152, 153, 165, 169, 173, 197, 464, 466,
]);
const DEEZER = 'https://api.deezer.com';
const TRACKS = 'https://apiv2.monochrome.st/default';
const UA = 'Mozilla/5.0 (compatible; hot-new-worker)';
const LIMITS = { fresh: 24, albums: 24, tracks: 30 };
const MATCH_THRESHOLD = 140;
const COMPILATION_RE = /\b(best of|greatest hits|gold|essential|collection|anthology|hits|live|unplugged|b-sides)\b/i;
const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*',
};

function cleanString(str) {
    return String(str || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\b(feat|featuring|ft)\.?\s+.*$/i, '')
        .replace(/[([{].*?[)\]}]/g, '')
        .replace(/[^a-z0-9]/g, '')
        .trim();
}

function loose(a, b) {
    return a && b && (a === b || a.includes(b) || b.includes(a));
}

function scoreTrack(c, t) {
    if (t.isrc && c.isrc && t.isrc.toLowerCase() === c.isrc.toLowerCase()) return 200;
    let score = 0;
    const tt = cleanString(t.title);
    const ct = cleanString(c.title);
    if (tt && ct) {
        if (tt === ct) score += 100;
        else if (tt.includes(ct) || ct.includes(tt)) score += 65;
    }
    const ta = cleanString(t.artist);
    if (ta && (c.artistNames || []).map(cleanString).some((n) => loose(n, ta))) score += 50;
    const td = Math.round(t.duration || 0);
    const cd = c.duration > 1000 ? Math.round(c.duration / 1000) : Math.round(c.duration || 0);
    if (td > 0 && cd > 0) {
        const diff = Math.abs(td - cd);
        if (diff <= 3) score += 25;
        else if (diff <= 7) score += 10;
    }
    return score;
}

class Budget {
    constructor(n) {
        this.left = n;
    }
    take() {
        if (this.left <= 0) return false;
        this.left--;
        return true;
    }
}

async function getJson(url) {
    const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': UA },
        signal: AbortSignal.timeout(FETCH_TIMEOUT),
    });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    const data = await res.json();
    if (data?.error) throw new Error(data.error.message || 'upstream error');
    return data;
}

async function pool(items, n, fn) {
    let i = 0;
    await Promise.all(
        Array.from({ length: Math.min(n, items.length) }, async () => {
            while (i < items.length) {
                const item = items[i++];
                try {
                    await fn(item);
                } catch {
                    /* empty */
                }
            }
        })
    );
}

const slimTrack = (t) => ({
    k: `t${t.id}`,
    title: t.title_short || t.title,
    artist: t.artist?.name || '',
    duration: t.duration,
});
const slimAlbum = (a, artist) => ({
    k: `a${a.id}`,
    title: a.title,
    artist: artist?.name || a.artist?.name || '',
    date: a.release_date || '',
});

async function loadSource(genre, budget) {
    const take = (p) => (budget.take() ? getJson(`${DEEZER}${p}`).catch(() => null) : null);
    const [releases, selection, albums, tracks] = await Promise.all([
        take(`/editorial/${genre}/releases?limit=30`),
        take(`/editorial/${genre}/selection`),
        take(`/chart/${genre}/albums?limit=40`),
        take(`/chart/${genre}/tracks?limit=40`),
    ]);
    const artists = [];
    const seen = new Set();
    for (const x of [...(tracks?.data || []), ...(albums?.data || [])]) {
        if (x.artist?.id && !seen.has(x.artist.id)) {
            seen.add(x.artist.id);
            artists.push({ id: x.artist.id, name: x.artist.name });
        }
    }
    return {
        releases: (releases?.data || []).map((a) => slimAlbum(a)),
        selection: (selection?.data || []).map((a) => slimAlbum(a)),
        albums: (albums?.data || []).map((a) => slimAlbum(a)),
        tracks: (tracks?.data || []).map(slimTrack),
        latest: [],
        pendingArtists: artists.slice(0, 60),
    };
}

async function scanLatest(src, budget) {
    const cutoff = Date.now() - 120 * 24 * 60 * 60 * 1000;
    const batch = [];
    while (src.pendingArtists.length && budget.take()) batch.push(src.pendingArtists.shift());
    await pool(batch, 6, async (artist) => {
        const list = (await getJson(`${DEEZER}/artist/${artist.id}/albums?limit=25`))?.data || [];
        list.filter(
            (x) =>
                x.record_type !== 'single' &&
                !COMPILATION_RE.test(x.title || '') &&
                Date.parse(x.release_date) >= cutoff
        )
            .sort((x, y) => Date.parse(y.release_date) - Date.parse(x.release_date))
            .slice(0, 2)
            .forEach((x) => src.latest.push(slimAlbum(x, artist)));
    });
}

async function matchTrack(t) {
    const q = encodeURIComponent(`${t.artist} ${t.title}`);
    const data = await getJson(`${TRACKS}/search/tracks?q=${q}&limit=10`);
    let best = null;
    let bestScore = 0;
    for (const c of data.tracks || []) {
        if (c.playable === false) continue;
        const s = scoreTrack(c, t);
        if (s > bestScore) {
            best = c;
            bestScore = s;
        }
    }
    return bestScore >= MATCH_THRESHOLD ? best : 0;
}

async function matchAlbum(a) {
    const q = encodeURIComponent(`${a.artist} ${a.title}`);
    const data = await getJson(`${TRACKS}/search/releases?q=${q}&limit=10`);
    const wantTitle = cleanString(a.title);
    const wantArtist = cleanString(a.artist);
    const items = (data.releases || []).filter((r) =>
        (r.artistNames || []).map(cleanString).some((n) => loose(n, wantArtist))
    );
    return (
        items.find((r) => cleanString(r.title) === wantTitle) ||
        items.find((r) => loose(cleanString(r.title), wantTitle)) ||
        0
    );
}

function sections(src) {
    const fresh = [
        ...src.releases,
        ...[...src.latest].sort((x, y) => Date.parse(y.date) - Date.parse(x.date)),
        ...src.selection,
    ];
    return { fresh, albums: src.albums, tracks: src.tracks };
}

function candidates(s) {
    return [
        s.tracks.slice(0, LIMITS.tracks + 10),
        s.fresh.slice(0, LIMITS.fresh + 10),
        s.albums.slice(0, LIMITS.albums + 10),
    ];
}

function interleave(lists) {
    const out = [];
    const max = Math.max(0, ...lists.map((l) => l.length));
    for (let i = 0; i < max; i++) for (const l of lists) if (l[i]) out.push(l[i]);
    return out;
}

function assemble(rec) {
    const s = sections(rec.src);
    const pick = (list, limit) => {
        const ids = new Set();
        const out = [];
        for (const item of list) {
            const m = rec.m[item.k];
            if (m && !ids.has(m.id)) {
                ids.add(m.id);
                out.push(m);
                if (out.length >= limit) break;
            }
        }
        return out;
    };
    const unresolved = candidates(s)
        .flat()
        .some((x) => !(x.k in rec.m));
    return {
        updated: rec.srcAt,
        complete: !unresolved && rec.src.pendingArtists.length === 0,
        newAlbums: pick(s.fresh, LIMITS.fresh),
        albums: pick(s.albums, LIMITS.albums),
        tracks: pick(s.tracks, LIMITS.tracks),
    };
}

async function run(env, genre) {
    const key = `g:${genre}`;
    const budget = new Budget(BUDGET);
    const rec = (await env.EXPLORE.get(key, 'json')) || { m: {} };
    rec.ranAt = Date.now();

    if (!rec.src || Date.now() - rec.srcAt > SRC_TTL) {
        rec.src = await loadSource(genre, budget);
        rec.srcAt = Date.now();
    }

    if (rec.src.pendingArtists.length) await scanLatest(rec.src, budget);

    const s = sections(rec.src);
    const keep = new Set([...s.fresh, ...s.albums, ...s.tracks].map((x) => x.k));
    for (const k of Object.keys(rec.m)) if (!keep.has(k)) delete rec.m[k];

    const todo = interleave(candidates(s)).filter((x) => !(x.k in rec.m));
    const batch = [];
    for (const item of todo) {
        if (!budget.take()) break;
        batch.push(item);
    }
    await pool(batch, 4, async (item) => {
        rec.m[item.k] = item.k.startsWith('t') ? await matchTrack(item) : await matchAlbum(item);
    });

    const next = assemble(rec);
    const size = (o) => o.newAlbums.length + o.albums.length + o.tracks.length;
    if (!rec.out || next.complete || size(next) >= size(rec.out)) rec.out = next;
    await env.EXPLORE.put(key, JSON.stringify(rec), { expirationTtl: 14 * 24 * 60 * 60 });
    return rec;
}

async function runOnce(env, genre, rec) {
    if (rec) {
        rec.ranAt = Date.now();
        await env.EXPLORE.put(`g:${genre}`, JSON.stringify(rec), { expirationTtl: 14 * 24 * 60 * 60 });
    }
    return run(env, genre);
}

function needsWork(rec) {
    if (!rec?.out) return true;
    if (Date.now() - (rec.ranAt || 0) < MIN_RUN_GAP) return false;
    return !rec.out.complete || Date.now() - rec.srcAt > SRC_TTL;
}

function json(body, status = 200, maxAge = 300) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${maxAge}`, ...CORS },
    });
}

export default {
    async fetch(request, env, ctx) {
        if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
        const url = new URL(request.url);
        if (url.pathname !== '/explore') return json({ error: 'not found' }, 404);
        if (!env.EXPLORE) return json({ error: 'KV binding EXPLORE missing' }, 500, 0);

        const genre = Number(url.searchParams.get('genre') || '0');
        if (!GENRES.has(genre)) return json({ error: 'bad genre' }, 400);

        try {
            let rec = await env.EXPLORE.get(`g:${genre}`, 'json');
            if (!rec?.out) {
                rec = await runOnce(env, genre, rec);
            } else if (needsWork(rec)) {
                ctx.waitUntil(runOnce(env, genre, rec));
            }
            return json(rec.out, 200, rec.out.complete ? 600 : 30);
        } catch (err) {
            console.error('hot-new-worker error:', err);
            return json({ error: 'Internal server error' }, 500, 0);
        }
    },

    async scheduled(_event, env, ctx) {
        if (!env.EXPLORE) return;
        const rec = await env.EXPLORE.get('g:0', 'json');
        if (needsWork(rec)) ctx.waitUntil(runOnce(env, 0, rec));
    },
};
