const ISO = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i;

/** Converts numeric, colon-separated, or ISO-8601 duration strings into seconds. */
export function toSeconds(value) {
    if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0;
    if (typeof value !== 'string') return 0;
    const s = value.trim();
    if (!s) return 0;
    const iso = s.length > 1 ? ISO.exec(s) : null;
    if (iso) return (+iso[1] || 0) * 86400 + (+iso[2] || 0) * 3600 + (+iso[3] || 0) * 60 + (+iso[4] || 0);
    if (/^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(s)) return s.split(':').reduce((a, p) => a * 60 + Number(p), 0);
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

export function normalizeTrackDurations(tracks) {
    let changed = false;
    if (!Array.isArray(tracks)) return changed;
    for (const t of tracks) {
        if (t && typeof t.duration === 'string') {
            t.duration = toSeconds(t.duration) || null;
            changed = true;
        }
    }
    return changed;
}

export const formatTime = (seconds) => {
    if (typeof seconds === 'string') seconds = toSeconds(seconds);
    if (isNaN(seconds)) return '0:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) {
        return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
};

export const calculateTotalDuration = (tracks) => {
    if (!Array.isArray(tracks) || tracks.length === 0) return 0;
    return tracks.reduce((total, track) => total + toSeconds(track?.duration), 0);
};

export const formatDuration = (seconds) => {
    if (!seconds || isNaN(seconds)) return '0 min';

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
        return `${hours} hr ${minutes} min`;
    }
    return `${minutes} min`;
};
