import { PORTABLE_SETTINGS } from './settings-schema';

export const exportSettings = (): Record<string, string> => {
    const settings: Record<string, string> = {};
    for (const { key } of Object.values(PORTABLE_SETTINGS)) {
        const value = localStorage.getItem(key);
        if (value !== null) settings[key] = value;
    }
    return settings;
};

export const applySettings = (data: Record<string, unknown>): number => {
    let count = 0;
    for (const { key, codec } of Object.values(PORTABLE_SETTINGS)) {
        if (!Object.hasOwn(data, key)) continue;
        const value = data[key];
        const raw = typeof value === 'string' ? value : JSON.stringify(value);
        if (raw === undefined || codec.decode(raw) === undefined) continue;
        localStorage.setItem(key, raw);
        count++;
    }
    return count;
};
