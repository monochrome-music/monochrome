// Tempo and key of songs from the ReccoBeats database, found by ISRC. Works for streamed songs and for files on the
// device. Answers are kept in IndexedDB, so each song is asked for once.
import { db } from './db.js';
import { formatKeyShort } from './musicalKey.js';
import { cleanString, scoreTrackCandidate, tracksStreamerAPI } from './tracks-api.js';

const FEATURES_URL = 'https://api.reccobeats.com/v1/audio-features';
const STORE_KEY = 'sound_data';
/** The most songs that the service accepts at once. */
const BATCH_SIZE = 40;
const TIMEOUT_MS = 10000;
const MAX_TRIES = 3;
const MAX_RETRY_WAIT_SECONDS = 30;
/** Songs that the database does not know are asked for again after this time, because it grows. */
const MISSING_FOR_MS = 30 * 24 * 60 * 60 * 1000;
/** Songs without an ISRC need a catalog search each, so a large untagged library is looked up a part at a time. */
const MAX_SEARCHES = 100;
const PARALLEL_SEARCHES = 4;
/** Same title, artist, and length. A cover or a live version has another tempo or key. */
const MIN_MATCH = 175;
const ISRC = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/;

const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** What a song is saved under: its ISRC, or its title and artist when a file on the device has no ISRC. */
function getSongKey(track) {
    if (!track || track.isPodcast || track.isTracker || track.type === 'video') return null;
    const isrc = String(track.isrc || '')
        .replace(/[\s-]/g, '')
        .toUpperCase();
    if (ISRC.test(isrc)) return isrc;
    const artist = cleanString(track.artist?.name);
    const title = cleanString(track.title);
    if (!track.isLocal || !artist || !title || !track.duration) return null;
    return `${artist}|${title}|${Math.round(track.duration)}`;
}

/** Fetches one batch of ISRCs, and waits when the service asks for it. */
async function fetchFeatures(isrcs) {
    for (let tries = 1; ; tries++) {
        const response = await fetch(`${FEATURES_URL}?ids=${isrcs.join(',')}`, {
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) return (await response.json()).content || [];
        if (response.status === 404) return [];
        if (response.status !== 429 || tries === MAX_TRIES) throw new Error(`ReccoBeats answered ${response.status}`);
        await wait(Math.min(Number(response.headers.get('Retry-After')) || 5, MAX_RETRY_WAIT_SECONDS));
    }
}

const searchCatalog = async (query) => (await tracksStreamerAPI.search(query)).tracks?.items || [];

/** Dispatches "result" with the songs of each finished batch. Their tempo and key are filled in by then. */
export class SoundData extends EventTarget {
    constructor({ store = db, fetchBatch = fetchFeatures, search = searchCatalog } = {}) {
        super();
        this.store = store;
        this.fetchBatch = fetchBatch;
        this.search = search;
        this.saved = {};
        this.waiting = new Map();
        this._isFetching = false;
    }

    async load() {
        this.saved = { ...(await this.store.getSetting(STORE_KEY)), ...this.saved };
    }

    get isRunning() {
        return this.waiting.size > 0;
    }

    /** The tempo and key of a song, or null when they are not known. */
    get(track) {
        const saved = this.saved[getSongKey(track)];
        return saved && !saved.missingSince ? saved : null;
    }

    isPending(track) {
        return this.waiting.has(getSongKey(track));
    }

    _isAnswered(key) {
        const saved = this.saved[key];
        return Boolean(saved) && !(Date.now() - saved.missingSince > MISSING_FOR_MS);
    }

    /** Fills in what the song does not have yet. Tags and the catalog win. */
    _apply(track) {
        const { bpm, key } = this.get(track) || {};
        track.bpm ||= bpm;
        track.key ||= key;
    }

    /**
     * Fills in the tempo and key of the songs, at once where they are saved and later where they have to be fetched.
     * Resolves when every song has its answer. It never rejects, because lists work without these details.
     */
    async request(tracks) {
        let searches = 0;
        const answers = [];
        for (const track of tracks) {
            const key = getSongKey(track);
            if (!key || (track.bpm && track.key)) continue;
            if (this._isAnswered(key)) {
                this._apply(track);
                continue;
            }
            if (!this.waiting.has(key)) {
                if (!ISRC.test(key) && ++searches > MAX_SEARCHES) continue;
                const entry = { tracks: new Set() };
                entry.answer = new Promise((resolve) => (entry.resolve = resolve));
                this.waiting.set(key, entry);
            }
            const entry = this.waiting.get(key);
            entry.tracks.add(track);
            answers.push(entry.answer);
        }
        if (answers.length && !this._isFetching) void this._fetchAll();
        await Promise.all(answers);
    }

    async _fetchAll() {
        this._isFetching = true;
        while (this.waiting.size) {
            // The list that was opened last is on the screen, so it goes first
            const keys = [...this.waiting.keys()].slice(-BATCH_SIZE);
            try {
                await this._fetchKeys(keys);
            } catch (error) {
                console.warn('Failed to look up tempo and key:', error);
                // The service or the connection is down, so the rest would fail as well
                keys.splice(0, keys.length, ...this.waiting.keys());
            }
            const entries = keys.map((key) => this.waiting.get(key));
            keys.forEach((key) => this.waiting.delete(key));
            const tracks = entries.flatMap((entry) => [...entry.tracks]);
            tracks.forEach((track) => this._apply(track));
            entries.forEach((entry) => entry.resolve());
            this.dispatchEvent(new CustomEvent('result', { detail: tracks }));
        }
        // Songs that are asked for during the save need a new round
        this._isFetching = false;
        await this.store
            .saveSetting(STORE_KEY, this.saved)
            .catch((error) => console.warn('Failed to save tempo and key:', error));
    }

    async _fetchKeys(keys) {
        const isrcs = new Map(keys.filter((key) => ISRC.test(key)).map((key) => [key, key]));
        const unnamed = keys.filter((key) => !isrcs.has(key));
        const findNext = async () => {
            for (let key = unnamed.pop(); key; key = unnamed.pop()) {
                isrcs.set(key, await this._findIsrc(this.waiting.get(key).tracks.values().next().value));
            }
        };
        await Promise.all(Array.from({ length: PARALLEL_SEARCHES }, findNext));

        const wanted = [...new Set([...isrcs.values()].filter(Boolean))];
        const features = wanted.length ? await this.fetchBatch(wanted) : [];
        for (const [key, isrc] of isrcs) {
            // One recording can be listed several times, once per release
            const found = isrc && features.find((item) => item.isrc === isrc && item.tempo > 0);
            this.saved[key] = found
                ? {
                      bpm: Math.round(found.tempo * 10) / 10,
                      key: found.key >= 0 ? formatKeyShort({ tonic: found.key, isMinor: found.mode === 0 }) : null,
                  }
                : { missingSince: Date.now() };
        }
    }

    /** Finds the ISRC of a file through the catalog, or null when no song there is the same recording. */
    async _findIsrc(track) {
        const candidates = await this.search(`${track.title} ${track.artist.name}`);
        const match = candidates.find(
            (candidate) => ISRC.test(candidate.isrc) && scoreTrackCandidate(candidate, track) >= MIN_MATCH
        );
        return match?.isrc || null;
    }
}

export const soundData = new SoundData();
