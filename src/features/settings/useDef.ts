import { useCallback, useEffect, useState } from 'react';
import { getSetting, setSetting, subscribeSetting, type SettingDef } from '@/engine/storage/settings';

export const useDef = <T>(def: SettingDef<T>): [T, (value: T) => void] => {
    const [value, setValue] = useState(() => getSetting(def));
    useEffect(() => subscribeSetting(def, setValue), [def]);
    const update = useCallback((next: T) => setSetting(def, next), [def]);
    return [value, update];
};
