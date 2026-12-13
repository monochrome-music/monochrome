import type { Codec } from './codecs';

export interface SettingDef<T> {
    readonly key: string;
    readonly codec: Codec<T>;
    readonly fallback: T | (() => T);
    readonly legacyKey?: string;
    readonly normalize?: (value: T) => T;
}

type Listener<T> = (value: T) => void;

const listeners = new Map<string, Set<Listener<never>>>();

export const defineSetting = <T>(def: SettingDef<T>): SettingDef<T> => def;

const fallbackOf = <T>(def: SettingDef<T>): T =>
    typeof def.fallback === 'function' ? (def.fallback as () => T)() : def.fallback;

const decode = <T>(def: SettingDef<T>, raw: string | null): T | undefined => {
    if (raw === null) return undefined;
    const value = def.codec.decode(raw);
    return value === undefined || !def.normalize ? value : def.normalize(value);
};

export const getSetting = <T>(def: SettingDef<T>): T => {
    try {
        const value = decode(def, localStorage.getItem(def.key));
        if (value !== undefined) return value;
        const legacy = def.legacyKey ? decode(def, localStorage.getItem(def.legacyKey)) : undefined;
        return legacy ?? fallbackOf(def);
    } catch {
        return fallbackOf(def);
    }
};

const notify = <T>(def: SettingDef<T>): void => {
    const set = listeners.get(def.key);
    if (!set?.size) return;
    const value = getSetting(def);
    for (const listener of set) (listener as Listener<T>)(value);
};

export const setSetting = <T>(def: SettingDef<T>, value: T): void => {
    const next = def.normalize ? def.normalize(value) : value;
    localStorage.setItem(def.key, def.codec.encode(next));
    notify(def);
};

export const resetSetting = <T>(def: SettingDef<T>): void => {
    localStorage.removeItem(def.key);
    notify(def);
};

export const subscribeSetting = <T>(def: SettingDef<T>, listener: Listener<T>): (() => void) => {
    let set = listeners.get(def.key);
    if (!set) {
        set = new Set();
        listeners.set(def.key, set);
    }
    set.add(listener as Listener<never>);
    const onStorage = (event: StorageEvent) => {
        if (event.key === def.key || event.key === null) listener(getSetting(def));
    };
    window.addEventListener('storage', onStorage);
    return () => {
        set.delete(listener as Listener<never>);
        window.removeEventListener('storage', onStorage);
    };
};
