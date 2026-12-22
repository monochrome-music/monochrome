const SETTINGS_KEY = 'studio-settings';
const TRACKS_KEY = 'studio-track-settings';
const SKIP_KEY = 'studio-skip-seconds';
// Speed lived in Settings before the Studio replaced it
const LEGACY_SPEED_KEY = 'audio-effects-speed';
const LEGACY_KEEP_PITCH_KEY = 'audio-effects-pitch-preserve';
const MAX_REMEMBERED_TRACKS = 500;

export const STUDIO_DEFAULTS = Object.freeze({
    speed: 1,
    keepPitch: true,
    pitch: 0,
    cents: 0,
    naturalVoice: true,
    vocalReduction: 0,
    reverb: 0,
    balance: 0,
});

export const STUDIO_LIMITS = Object.freeze({
    speed: [0.25, 4],
    pitch: [-12, 12],
    cents: [-50, 50],
    vocalReduction: [0, 100],
    reverb: [0, 100],
    balance: [-100, 100],
});

export const SKIP_SECONDS_OPTIONS = [5, 10, 15, 30];

/** Fills gaps with defaults and keeps every number in range, whatever was stored. */
export function normalizeStudioValues(values) {
    const result = { ...STUDIO_DEFAULTS };
    for (const key of Object.keys(result)) {
        const value = values?.[key];
        const limits = STUDIO_LIMITS[key];
        if (!limits) {
            if (typeof value === 'boolean') result[key] = value;
        } else if (Number.isFinite(value)) {
            result[key] = Math.min(limits[1], Math.max(limits[0], value));
        }
    }
    return result;
}

const readJson = (key) => {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch {
        return null;
    }
};

const readLegacyValues = () => ({
    speed: Number.parseFloat(localStorage.getItem(LEGACY_SPEED_KEY)),
    keepPitch: localStorage.getItem(LEGACY_KEEP_PITCH_KEY) !== 'false',
});

/** Studio values for music, for podcasts, and for single tracks the listener asked to remember. */
export const studioSettings = {
    get(scope = 'music') {
        const saved = readJson(SETTINGS_KEY)?.[scope];
        return normalizeStudioValues(saved ?? (scope === 'music' ? readLegacyValues() : null));
    },

    set(scope, values) {
        localStorage.setItem(
            SETTINGS_KEY,
            JSON.stringify({ ...readJson(SETTINGS_KEY), [scope]: normalizeStudioValues(values) })
        );
    },

    readTracks() {
        const entries = readJson(TRACKS_KEY);
        return new Map(Array.isArray(entries) ? entries : []);
    },

    getForTrack(trackId) {
        const values = this.readTracks().get(String(trackId));
        return values ? normalizeStudioValues(values) : null;
    },

    rememberTrack(trackId, values) {
        const tracks = this.readTracks();
        // The newest entry goes last, so the oldest ones are dropped first
        tracks.delete(String(trackId));
        tracks.set(String(trackId), normalizeStudioValues(values));
        localStorage.setItem(TRACKS_KEY, JSON.stringify([...tracks].slice(-MAX_REMEMBERED_TRACKS)));
    },

    forgetTrack(trackId) {
        const tracks = this.readTracks();
        if (tracks.delete(String(trackId))) localStorage.setItem(TRACKS_KEY, JSON.stringify([...tracks]));
    },

    getSkipSeconds() {
        const seconds = Number(localStorage.getItem(SKIP_KEY));
        return SKIP_SECONDS_OPTIONS.includes(seconds) ? seconds : 10;
    },

    setSkipSeconds(seconds) {
        localStorage.setItem(SKIP_KEY, String(seconds));
    },
};
