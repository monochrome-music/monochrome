const VERSION_TAGS =
    /\b(live|en vivo|ao vivo|remix|acoustic|instrumental|karaoke|demo|sped up|slowed|nightcore|a ?cappella|cover|radio edit|clean|edited|censored)\b/g;

const CLEAN_ALIASES = new Set(['edited', 'censored']);

/** Extracts normalized version tags (such as live, remix, or clean) from a track title. */
export const versionTags = (title) =>
    new Set(
        (
            String(title || '')
                .toLowerCase()
                .match(VERSION_TAGS) || []
        ).map((t) => {
            const tag = t.replace(/\s+/g, ' ');
            return CLEAN_ALIASES.has(tag) ? 'clean' : tag;
        })
    );

/** True when the candidate title introduces a version tag not requested by the target title. */
export function hasUnwantedVersion(candidateTitle, targetTitle) {
    const wanted = versionTags(targetTitle);
    return [...versionTags(candidateTitle)].some((t) => !wanted.has(t));
}

export function parseExplicit(value) {
    if (typeof value === 'boolean') return value;
    const v = String(value ?? '')
        .trim()
        .toLowerCase();
    if (['true', 'yes', 'y', '1', 'explicit', 'e'].includes(v)) return true;
    if (['false', 'no', 'n', '0', 'clean', 'c'].includes(v)) return false;
    return null;
}

export function explicitFit(candidate, targetExplicit) {
    if (targetExplicit !== true || typeof candidate?.explicit !== 'boolean') return 0;
    return candidate.explicit ? 1 : -2;
}

export function preferExplicit(candidates, targetExplicit) {
    if (targetExplicit !== true || !candidates.some((c) => c?.explicit === true)) return candidates;
    return candidates.filter((c) => c?.explicit !== false);
}
