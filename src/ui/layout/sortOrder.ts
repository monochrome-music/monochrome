export const nudgeTarget = (from: number, step: number, count: number): number | null => {
    const to = from + step;
    if (from < 0 || from >= count || to < 0 || to >= count || to === from) return null;
    return to;
};

export const moveItem = <T>(items: readonly T[], from: number, to: number): T[] => {
    const next = [...items];
    const [moved] = next.splice(from, 1);
    if (moved !== undefined) next.splice(to, 0, moved);
    return next;
};

export const occurrenceKeys = <T>(items: readonly T[], keyOf: (item: T) => string | number): string[] => {
    const seen = new Map<string | number, number>();
    return items.map((item) => {
        const key = keyOf(item);
        const count = seen.get(key) ?? 0;
        seen.set(key, count + 1);
        return `${key}:${count}`;
    });
};
