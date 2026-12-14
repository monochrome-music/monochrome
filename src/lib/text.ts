export const cleanString = (value: string | null | undefined): string =>
    (value || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\b(feat|featuring|ft)\.?\s+.*$/i, '')
        .replace(/[([{].*?[)\]}]/g, '')
        .replace(/[^a-z0-9]/g, '');

export const normalizeName = (value: string | null | undefined): string =>
    (value || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/\s*[([].*?[)\]]\s*/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

export const wordOverlap = (a: string, b: string): number => {
    const left = new Set(normalizeName(a).split(' ').filter(Boolean));
    const right = normalizeName(b).split(' ').filter(Boolean);
    if (!left.size || !right.length) return 0;
    return right.filter((word) => left.has(word)).length / Math.max(left.size, right.length);
};

export const escapeHtml = (value: string): string =>
    value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

export const textOf = (value: unknown): string | null => {
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    if (value && typeof value === 'object' && 'text' in value) return textOf(value.text);
    return null;
};
