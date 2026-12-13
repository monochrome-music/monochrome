export interface ButterchurnLibrary {
    readonly presets: Readonly<Record<string, object>>;
    readonly names: readonly string[];
}

const SKIP_PATTERNS = ['flexi', 'empty', 'test', '_'];

let pending: Promise<ButterchurnLibrary> | null = null;

const load = async (): Promise<ButterchurnLibrary> => {
    const packs = await Promise.all([
        import('butterchurn-presets/lib/butterchurnPresetsMinimal.min.js'),
        import('butterchurn-presets/lib/butterchurnPresetsNonMinimal.min.js'),
    ]);
    const presets = Object.assign({}, ...packs.map((pack) => pack.default.getPresets())) as Record<string, object>;
    const names = Object.keys(presets)
        .filter((name) => !SKIP_PATTERNS.some((pattern) => name.toLowerCase().includes(pattern)))
        .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    return { presets, names };
};

export const loadButterchurnLibrary = (): Promise<ButterchurnLibrary> => {
    pending ??= load().catch(() => {
        pending = null;
        return { presets: {}, names: [] };
    });
    return pending;
};
