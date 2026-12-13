const VERSION_TAGS =
    /\b(live|en vivo|ao vivo|remix|acoustic|instrumental|karaoke|demo|sped up|slowed|nightcore|a ?cappella|cover|radio edit|clean|edited|censored)\b/g;

const CLEAN_ALIASES: ReadonlySet<string> = new Set(['edited', 'censored']);

const versionTags = (title: string): Set<string> =>
    new Set(
        (title.toLowerCase().match(VERSION_TAGS) ?? []).map((match) => {
            const tag = match.replace(/\s+/g, ' ');
            return CLEAN_ALIASES.has(tag) ? 'clean' : tag;
        })
    );

export const hasUnwantedVersion = (candidateTitle: string, targetTitle: string): boolean => {
    const wanted = versionTags(targetTitle);
    return [...versionTags(candidateTitle)].some((tag) => !wanted.has(tag));
};

const TRUE_VALUES: ReadonlySet<string> = new Set(['true', 'yes', 'y', '1', 'explicit', 'e']);
const FALSE_VALUES: ReadonlySet<string> = new Set(['false', 'no', 'n', '0', 'clean', 'c']);

export const parseExplicit = (value: string | null | undefined): boolean | null => {
    const normalized = (value ?? '').trim().toLowerCase();
    if (TRUE_VALUES.has(normalized)) return true;
    if (FALSE_VALUES.has(normalized)) return false;
    return null;
};

export const explicitFit = (candidate: { explicit?: boolean }, targetExplicit: boolean | null | undefined): number => {
    if (targetExplicit !== true || typeof candidate.explicit !== 'boolean') return 0;
    return candidate.explicit ? 1 : -2;
};

export const preferExplicit = <T extends { explicit?: boolean }>(
    candidates: readonly T[],
    targetExplicit: boolean | null | undefined
): readonly T[] => {
    if (targetExplicit !== true || !candidates.some((candidate) => candidate.explicit === true)) return candidates;
    return candidates.filter((candidate) => candidate.explicit !== false);
};
