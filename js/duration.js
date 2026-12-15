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
