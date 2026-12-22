import { cleanString, scoreTrackCandidate, normalizeTracksTrack, normalizeTracksRelease } from './tracks-api.js';

const DEEZER_API = 'https://api.deezer.com';
const WORLDWIDE_CHART_PLAYLIST = 3155776842;
const CACHE_TTL = 6 * 60 * 60 * 1000;
const MATCH_THRESHOLD = 140;
const COMPILATION_RE = /\b(best of|greatest hits|gold|essential|collection|anthology|hits|live|unplugged|b-sides)\b/i;

function exploreBase() {
    let stored = '';
    try {
        stored = localStorage.getItem('explore-worker-url') || '';
    } catch {}
    return (stored || import.meta.env.VITE_EXPLORE_WORKER || 'https://cache12345.opsectron3000.workers.dev').replace(
        /\/+$/,
        ''
    );
}

function proxyBase() {
    let stored = '';
    try {
        stored = localStorage.getItem('deezer-proxy-url') || '';
    } catch {}
    return (stored || import.meta.env.VITE_DEEZER_PROXY || '').replace(/\/+$/, '');
}

let jsonpSeq = 0;
function jsonp(url, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
        const cb = `__dz_cb_${Date.now().toString(36)}_${jsonpSeq++}`;
        const script = document.createElement('script');
        const cleanup = () => {
            clearTimeout(timer);
            delete window[cb];
            script.remove();
        };
        const timer = setTimeout(() => {
            cleanup();
            reject(new Error('Deezer request timed out'));
        }, timeoutMs);
        window[cb] = (data) => {
            cleanup();
            resolve(data);
        };
        script.onerror = () => {
            cleanup();
            reject(new Error('Deezer request failed'));
        };
        script.src = `${url}${url.includes('?') ? '&' : '?'}output=jsonp&callback=${cb}`;
        document.head.appendChild(script);
    });
}

async function runPool(items, concurrency, fn) {
    const results = new Array(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            try {
                results[i] = await fn(items[i], i);
            } catch {
                results[i] = null;
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
    return results;
}

function interleave(lists) {
    const out = [];
    const max = Math.max(0, ...lists.map((l) => l.length));
    for (let i = 0; i < max; i++) for (const l of lists) if (l[i]) out.push(l[i]);
    return out;
}

/** The albums a list of Deezer tracks comes from, in order and without repeats. */
export function albumsOfTracks(tracks) {
    const albums = new Map();
    for (const { album, artist } of tracks) {
        if (album?.id && !albums.has(album.id)) albums.set(album.id, { ...album, artist });
    }
    return [...albums.values()];
}

function seedArtistName(track) {
    return track?.artist?.name || track?.artists?.[0]?.name || (typeof track?.artist === 'string' ? track.artist : '');
}

// Deezer item id -> matched catalog item (or null), persisted so the home page doesn't
// re-run dozens of catalog searches on every visit.
const MATCH_STORE_KEY = 'dz-match-cache-v1';
const MATCH_TTL = 7 * 24 * 60 * 60 * 1000;
const MATCH_MAX = 800;

// Finished recommendation lists, keyed by seed artists. Deezer radio is randomized, so
// without this every home visit produced new candidates and a fresh round of searches.
const RECS_STORE_KEY = 'dz-recs-cache-v1';
const RECS_TTL = 6 * 60 * 60 * 1000;
const RECS_MAX = 20;

class PersistentCache {
    constructor(storeKey, ttl, max) {
        Object.assign(this, { storeKey, ttl, max, map: new Map(), timer: null });
        try {
            const now = Date.now();
            for (const [k, v] of JSON.parse(localStorage.getItem(storeKey) || '[]')) {
                if (now - v.t < ttl) this.map.set(k, v);
            }
        } catch {}
    }

    get(key) {
        const v = this.map.get(key);
        return v && Date.now() - v.t < this.ttl ? v : undefined;
    }

    delete(key) {
        this.map.delete(key);
    }

    set(key, item) {
        this.map.delete(key);
        this.map.set(key, { t: Date.now(), item });
        while (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
        clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            try {
                localStorage.setItem(this.storeKey, JSON.stringify([...this.map]));
            } catch {
                try {
                    localStorage.removeItem(this.storeKey);
                } catch {}
            }
        }, 2000);
    }

    async wrap(key, fn) {
        if (!key) return fn();
        const hit = this.get(key);
        if (hit) return hit.item;
        const item = await fn();
        // Empty lists usually mean upstream trouble; don't pin them.
        if (!(Array.isArray(item) && item.length === 0)) this.set(key, item);
        return item;
    }
}

export class DeezerRecommendations {
    constructor(musicApi) {
        this.musicApi = musicApi;
        this.cache = new Map();
        this.pending = new Map();
        this.matches = new PersistentCache(MATCH_STORE_KEY, MATCH_TTL, MATCH_MAX);
        this.recs = new PersistentCache(RECS_STORE_KEY, RECS_TTL, RECS_MAX);
    }

    async get(path) {
        const hit = this.cache.get(path);
        if (hit && Date.now() - hit.t < CACHE_TTL) return hit.data;
        if (this.pending.has(path)) return this.pending.get(path);

        const req = (async () => {
            const base = proxyBase();
            let data;
            if (base) {
                const res = await fetch(`${base}${path}`);
                if (!res.ok) throw new Error(`Deezer proxy ${res.status}`);
                data = await res.json();
            } else {
                data = await jsonp(`${DEEZER_API}${path}`);
            }
            if (data?.error) throw new Error(data.error.message || 'Deezer error');
            this.cache.set(path, { t: Date.now(), data });
            if (this.cache.size > 500) this.cache.delete(this.cache.keys().next().value);
            return data;
        })();
        this.pending.set(path, req);
        try {
            return await req;
        } finally {
            this.pending.delete(path);
        }
    }

    async artistIdForSeed(seed) {
        const isrc = (seed?.isrc || '').trim();
        if (isrc) {
            try {
                const t = await this.get(`/track/isrc:${encodeURIComponent(isrc)}`);
                if (t?.artist?.id) return t.artist.id;
            } catch {}
        }
        return this.artistIdForName(seedArtistName(seed));
    }

    async artistIdForName(name) {
        if (!name) return null;
        const data = await this.get(`/search/artist?q=${encodeURIComponent(name)}&limit=5`);
        const want = cleanString(name);
        const items = data?.data || [];
        return (items.find((a) => cleanString(a.name) === want) || items[0])?.id || null;
    }

    async seedArtistIds(seeds, max) {
        const byName = new Map();
        for (const s of seeds) {
            const name = cleanString(seedArtistName(s));
            if (name && !byName.has(name)) byName.set(name, s);
            if (byName.size >= max) break;
        }
        const ids = await runPool([...byName.values()], 4, (s) => this.artistIdForSeed(s));
        return [...new Set(ids.filter(Boolean))];
    }

    matchTrack(dz) {
        return this.matches.wrap(dz?.id ? `t${dz.id}` : null, () => this.searchMatchTrack(dz));
    }

    matchAlbum(dzAlbum, artistName) {
        return this.matches.wrap(dzAlbum?.id ? `a${dzAlbum.id}` : null, () =>
            this.searchMatchAlbum(dzAlbum, artistName)
        );
    }

    async searchMatchTrack(dz) {
        const title = dz.title_short || dz.title;
        const artist = dz.artist?.name || '';
        if (!title || !artist) return null;
        const res = await this.musicApi.searchTracks(`${artist} ${title}`, { limit: 5, skipReleaseInfo: true });
        const target = { title, artist: { name: artist }, duration: dz.duration, isrc: dz.isrc };
        let best = null;
        let bestScore = 0;
        for (const c of res?.items || []) {
            if (c.isUnavailable) continue;
            const score = scoreTrackCandidate(
                { ...c, artistNames: (c.artists || [c.artist]).map((a) => a?.name || '') },
                target
            );
            if (score > bestScore) {
                best = c;
                bestScore = score;
            }
        }
        return bestScore >= MATCH_THRESHOLD ? best : null;
    }

    async searchMatchAlbum(dzAlbum, artistName) {
        const res = await this.musicApi.searchAlbums(`${artistName} ${dzAlbum.title}`, {
            limit: 5,
            skipReleaseInfo: true,
        });
        const wantTitle = cleanString(dzAlbum.title);
        const wantArtist = cleanString(artistName);
        const artistOk = (a) =>
            (a.artists || [a.artist]).some((x) => {
                const n = cleanString(x?.name || '');
                return n && (n === wantArtist || n.includes(wantArtist) || wantArtist.includes(n));
            });
        const items = (res?.items || []).filter(artistOk);
        return (
            items.find((a) => cleanString(a.title) === wantTitle) ||
            items.find((a) => {
                const t = cleanString(a.title);
                return t && (t.includes(wantTitle) || wantTitle.includes(t));
            }) ||
            null
        );
    }

    seedKey(kind, seeds, limit) {
        const names = [...new Set(seeds.map((s) => cleanString(seedArtistName(s))).filter(Boolean))].sort();
        return names.length ? `${kind}:${limit}:${names.join(',')}` : null;
    }

    async recommendedTracks(seeds, limit = 20, options = {}) {
        const key = this.seedKey('t', seeds, limit);
        if (options.skipCache && key) this.recs.delete(key);
        return this.recs.wrap(key, () => this.buildRecommendedTracks(seeds, limit, options));
    }

    async buildRecommendedTracks(seeds, limit, options) {
        const artistIds = await this.seedArtistIds(seeds, 6);
        if (!artistIds.length) return [];

        if (options.skipCache) for (const id of artistIds) this.cache.delete(`/artist/${id}/radio?limit=40`);
        const radios = await runPool(artistIds, 4, (id) => this.get(`/artist/${id}/radio?limit=40`));

        const seedKeys = new Set(seeds.map((s) => `${cleanString(seedArtistName(s))}|${cleanString(s?.title)}`));
        const seen = new Set();
        const candidates = interleave(radios.map((r) => [...(r?.data || [])].sort(() => Math.random() - 0.5))).filter(
            (t) => {
                const key = `${cleanString(t.artist?.name)}|${cleanString(t.title_short || t.title)}`;
                if (seen.has(key) || seedKeys.has(key)) return false;
                seen.add(key);
                return true;
            }
        );

        const matched = await runPool(candidates.slice(0, Math.ceil(limit * 1.3)), 4, (t) => this.matchTrack(t));
        return matched.filter(Boolean);
    }

    async albumsFromRelated(artistIds, limit, excludeArtistIds = new Set()) {
        const related = await runPool(artistIds, 4, (id) => this.get(`/artist/${id}/related?limit=12`));
        const seen = new Set(excludeArtistIds);
        const relArtists = interleave(related.map((r) => r?.data || [])).filter((a) => {
            if (seen.has(a.id)) return false;
            seen.add(a.id);
            return true;
        });

        const picks = await runPool(relArtists.slice(0, Math.ceil(limit * 1.6)), 4, async (a) => {
            const albums = (await this.get(`/artist/${a.id}/albums?limit=25`))?.data || [];
            const full = albums.filter((x) => x.record_type === 'album' && !COMPILATION_RE.test(x.title || ''));
            const pool = (full.length ? full : albums).sort((x, y) => (y.fans || 0) - (x.fans || 0)).slice(0, 3);
            if (!pool.length) return null;
            const choice = pool[Math.floor(Math.random() * pool.length)];
            return (
                (await this.matchAlbum(choice, a.name)) ||
                (choice !== pool[0] ? this.matchAlbum(pool[0], a.name) : null)
            );
        });

        const ids = new Set();
        return picks.filter((a) => a && !ids.has(a.id) && ids.add(a.id)).slice(0, limit);
    }

    async recommendedAlbums(seeds, limit = 12) {
        return this.recs.wrap(this.seedKey('a', seeds, limit), () => this.buildRecommendedAlbums(seeds, limit));
    }

    async buildRecommendedAlbums(seeds, limit) {
        const artistIds = await this.seedArtistIds(seeds, 5);
        if (!artistIds.length) return [];
        return this.albumsFromRelated(artistIds, limit, new Set(artistIds));
    }

    async similarAlbumsForArtist(artistName, limit = 12) {
        const id = await this.artistIdForName(artistName);
        if (!id) return [];
        return this.albumsFromRelated([id], limit, new Set([id]));
    }

    async matchTracks(dzTracks, limit) {
        const matched = await runPool(dzTracks, 8, (t) => this.matchTrack(t));
        const ids = new Set();
        return matched.filter((t) => t && !ids.has(t.id) && ids.add(t.id)).slice(0, limit);
    }

    async matchAlbums(dzAlbums, limit) {
        const matched = await runPool(dzAlbums, 8, (a) => (a?.artist?.name ? this.matchAlbum(a, a.artist.name) : null));
        const ids = new Set();
        return matched.filter((a) => a && !ids.has(a.id) && ids.add(a.id)).slice(0, limit);
    }

    async genres() {
        const data = await this.get('/genre');
        return (data?.data || []).filter((g) => g.id !== 0).map((g) => ({ id: g.id, name: g.name }));
    }

    async explore(genreId = 0) {
        const cached = await this.exploreFromWorker(genreId);
        if (cached) return cached;
        return this.exploreLocal(genreId);
    }

    async exploreFromWorker(genreId) {
        const base = exploreBase();
        if (!base) return null;
        try {
            const res = await fetch(`${base}/explore?genre=${genreId}`);
            if (!res.ok) return null;
            const data = await res.json();
            const tracks = (data.tracks || []).map(normalizeTracksTrack).filter(Boolean);
            const newAlbums = (data.newAlbums || []).map(normalizeTracksRelease).filter(Boolean);
            const albums = (data.albums || []).map(normalizeTracksRelease).filter(Boolean);
            if (tracks.length + newAlbums.length + albums.length < 12) return null;
            this.musicApi.cacheTracks?.(tracks);
            return { newAlbums, albums, tracks };
        } catch {
            return null;
        }
    }

    // Deezer sends empty track and album charts to some countries. Its worldwide chart playlist is
    // available everywhere, but has no genre versions.
    async worldwideTracks(genreId) {
        if (Number(genreId) !== 0) return { data: [] };
        const playlist = await this.get(`/playlist/${WORLDWIDE_CHART_PLAYLIST}/tracks?limit=40`).catch(() => null);
        return { data: playlist?.data || [] };
    }

    async exploreLocal(genreId = 0) {
        const safe = (p) => this.get(p).catch(() => null);
        const [releases, selection, regionAlbums, regionTracks] = await Promise.all([
            safe(`/editorial/${genreId}/releases?limit=30`),
            safe(`/editorial/${genreId}/selection`),
            safe(`/chart/${genreId}/albums?limit=40`),
            safe(`/chart/${genreId}/tracks?limit=40`),
        ]);
        const chartTracks = regionTracks?.data?.length ? regionTracks : await this.worldwideTracks(genreId);
        const chartAlbums = regionAlbums?.data?.length ? regionAlbums : { data: albumsOfTracks(chartTracks.data) };
        const chartArtists = [];
        const seenArtists = new Set();
        for (const t of [...(chartTracks?.data || []), ...(chartAlbums?.data || [])]) {
            const a = t.artist;
            if (a?.id && !seenArtists.has(a.id)) {
                seenArtists.add(a.id);
                chartArtists.push(a);
            }
        }
        const cutoff = Date.now() - 120 * 24 * 60 * 60 * 1000;
        const latest = await runPool(chartArtists.slice(0, 30), 6, async (a) => {
            const list = (await this.get(`/artist/${a.id}/albums?limit=25`))?.data || [];
            const recent = list
                .filter((x) => x.record_type !== 'single' && Date.parse(x.release_date) >= cutoff)
                .sort((x, y) => Date.parse(y.release_date) - Date.parse(x.release_date))[0];
            return recent ? { ...recent, artist: a } : null;
        });
        const fresh = [
            ...(releases?.data || []),
            ...latest.filter(Boolean).sort((x, y) => Date.parse(y.release_date) - Date.parse(x.release_date)),
            ...(selection?.data || []),
        ];
        const [newAlbums, albums, tracks] = await Promise.all([
            this.matchAlbums(fresh, 24),
            this.matchAlbums(chartAlbums?.data || [], 24),
            this.matchTracks(chartTracks?.data || [], 30),
        ]);
        return { newAlbums, albums, tracks };
    }
}
