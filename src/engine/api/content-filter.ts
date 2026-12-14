const BLOCKED_COPYRIGHTS = [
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

const BLOCKED_LABELS = ['Z2xvYmFsIHJlY29yZHM='].map(atob);

type CopyrightLike = string | { text?: string } | null | undefined;

const copyrightTexts = (c: CopyrightLike | CopyrightLike[]): string[] => {
    if (!c) return [];
    if (Array.isArray(c)) return c.flatMap((entry) => copyrightTexts(entry));
    const text = typeof c === 'string' ? c : c.text;
    return typeof text === 'string' && text ? [text] : [];
};

export const isBlockedCopyright = (c: CopyrightLike | CopyrightLike[]): boolean =>
    copyrightTexts(c).some((text) => BLOCKED_COPYRIGHTS.some((s) => text.toLowerCase().includes(s)));

export const isBlockedLabel = (label: string | null | undefined): boolean => {
    const text = typeof label === 'string' ? label.trim().toLowerCase() : '';
    if (!text) return false;
    return BLOCKED_LABELS.some((blocked) => {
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

const BLOCKED_PROJECTS = ([['MXl2Mnlud2JqbnlydjQ1ajRsbjBpMmY4MHBuY3NtcF93X2R2aWItdXRheHc=', 'dmll']] as const).map(
    ([sheet, project]) => [atob(sheet), atob(project)] as const
);

const BLOCKED_TRACKS = ['dHJhY2tlci0xeXYyeW53YmpueXJ2NDVqNGxuMGkyZjgwcG5jc21wX3dfZHZpYi11dGF4dy12aWUtNQ=='].map(atob);

export const isBlockedTrackerProject = (
    sheetId: string | null | undefined,
    projectName: string | null | undefined
): boolean =>
    !!sheetId &&
    !!projectName &&
    BLOCKED_PROJECTS.some(
        ([sheet, project]) => sheetId.toLowerCase() === sheet && projectName.toLowerCase() === project
    );

export const isBlockedTrackerTrack = (trackId: string | null | undefined): boolean =>
    !!trackId && BLOCKED_TRACKS.some((t) => trackId.toLowerCase() === t);
