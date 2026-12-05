const _cr = [
    'emVl',
    'em1j',
    'emluZyBtdXNpYw==',
    'ZXRjIGJvbGx5d29vZA==',
    'Ym9sbHl3b29kIG11c2lj',
    'ZXNzZWw=',
    'emluZGFnaQ==',
    'ZWQgc2hlZXJhbg==',
    'Z2xvYmFsIHJlY29yZHM=',
].map(atob);

// Labels (and imprints distributed by them) that must never be surfaced.
// Keep the base64 encoding in sync with the blocklist above.
const _bl = [
    'Z2xvYmFsIHJlY29yZHM=', // global records
    'a2hr', // khk (Killa Fonic's imprint, distributed by Global Records)
].map(atob);

type CopyrightLike = string | { text?: string } | null | undefined;

const copyrightTexts = (c: CopyrightLike | CopyrightLike[]): string[] => {
    if (!c) return [];
    if (Array.isArray(c)) return c.flatMap((entry) => copyrightTexts(entry));
    const text = typeof c === 'string' ? c : c?.text;
    return text ? [text] : [];
};

export const isBlockedCopyright = (c: CopyrightLike | CopyrightLike[]): boolean =>
    copyrightTexts(c).some((text) => _cr.some((s) => text.toLowerCase().includes(s)));

export const isBlockedLabel = (label: string | null | undefined): boolean => {
    const text = String(label || '')
        .trim()
        .toLowerCase();
    if (!text) return false;
    return _bl.some((blocked) => {
        if (blocked.includes(' ')) return text.includes(blocked);
        return (
            text === blocked ||
            text.startsWith(`${blocked} `) ||
            text.startsWith(`${blocked}/`) ||
            text.startsWith(`${blocked},`) ||
            text.startsWith(`${blocked}-`)
        );
    });
};

// Checks every field a release/track can expose a label or copyright through.
export const isBlockedMetadata = (
    item:
        | string
        | {
              copyright?: CopyrightLike | CopyrightLike[];
              copyrights?: CopyrightLike | CopyrightLike[];
              label?: string | null;
              recordLabel?: string | null;
              releaseLabel?: string | null;
          }
        | null
        | undefined
): boolean => {
    if (!item) return false;
    if (typeof item === 'string') return isBlockedCopyright(item) || isBlockedLabel(item);
    return (
        isBlockedCopyright(item.copyright) ||
        isBlockedCopyright(item.copyrights) ||
        isBlockedLabel(item.label) ||
        isBlockedLabel(item.recordLabel) ||
        isBlockedLabel(item.releaseLabel)
    );
};

const _bp = [['MXl2Mnlud2JqbnlydjQ1ajRsbjBpMmY4MHBuY3NtcF93X2R2aWItdXRheHc=', 'dmll']].map(
    ([s, p]) => [atob(s), atob(p)] as [string, string]
);

const _bt = ['dHJhY2tlci0xeXYyeW53YmpueXJ2NDVqNGxuMGkyZjgwcG5jc21wX3dfZHZpYi11dGF4dy12aWUtNQ=='].map(atob);

export const isBlockedTrackerProject = (
    sheetId: string | null | undefined,
    projectName: string | null | undefined
): boolean =>
    !!sheetId && !!projectName && _bp.some(([s, p]) => sheetId.toLowerCase() === s && projectName.toLowerCase() === p);

export const isBlockedTrackerTrack = (trackId: string | null | undefined): boolean =>
    !!trackId && _bt.some((t) => trackId.toLowerCase() === t);
