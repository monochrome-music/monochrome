import { getSetting, subscribeSetting, type SettingDef } from '@/engine/storage/settings';

interface WatchedSetting<T> {
    readonly value: T;
    dispose(): void;
}

export const watchSetting = <T>(def: SettingDef<T>): WatchedSetting<T> => {
    let value = getSetting(def);
    const dispose = subscribeSetting(def, (next) => {
        value = next;
    });
    return {
        get value() {
            return value;
        },
        dispose,
    };
};
