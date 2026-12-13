const ISO = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i;
const CLOCK = /^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/;

export const toSeconds = (value: unknown): number => {
    if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0;
    if (typeof value !== 'string') return 0;
    const text = value.trim();
    const iso = text.length > 1 ? ISO.exec(text) : null;
    if (iso) {
        const part = (index: number) => Number(iso[index]) || 0;
        return part(1) * 86400 + part(2) * 3600 + part(3) * 60 + part(4);
    }
    if (CLOCK.test(text)) return text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
    const n = Number(text);
    return Number.isFinite(n) && n > 0 ? n : 0;
};
