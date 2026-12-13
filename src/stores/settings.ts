import { useCallback, useSyncExternalStore } from 'react';
import { getSetting, resetSetting, setSetting, subscribeSetting, type SettingDef } from '@/engine/storage/settings';
import { SETTINGS, type SettingName, type Settings } from '@/engine/storage/settings-schema';

const cache = new Map<SettingName, { value: unknown }>();

const def = <K extends SettingName>(name: K): SettingDef<Settings[K]> =>
    SETTINGS[name] as unknown as SettingDef<Settings[K]>;

export const getSettingValue = <K extends SettingName>(name: K): Settings[K] => {
    let entry = cache.get(name);
    if (!entry) {
        entry = { value: getSetting(def(name)) };
        cache.set(name, entry);
    }
    return entry.value as Settings[K];
};

const subscribe = (name: SettingName, onChange: () => void): (() => void) => {
    cache.delete(name);
    return subscribeSetting(def(name), (value) => {
        cache.set(name, { value });
        onChange();
    });
};

export const setSettingValue = <K extends SettingName>(name: K, value: Settings[K]): void => {
    setSetting(def(name), value);
    cache.set(name, { value: getSetting(def(name)) });
};

export const resetSettingValue = (name: SettingName): void => {
    resetSetting(def(name));
    cache.set(name, { value: getSetting(def(name)) });
};

export const useSetting = <K extends SettingName>(name: K): Settings[K] =>
    useSyncExternalStore(
        useCallback((onChange: () => void) => subscribe(name, onChange), [name]),
        () => getSettingValue(name)
    );

export const useSettingState = <K extends SettingName>(name: K): [Settings[K], (value: Settings[K]) => void] => {
    const value = useSetting(name);
    const update = useCallback((next: Settings[K]) => setSettingValue(name, next), [name]);
    return [value, update];
};
