import { useCallback, useSyncExternalStore } from 'react';
import { getSetting, subscribeSetting, type SettingDef } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Condition } from './types';

const defOf = (condition: Condition) => SETTINGS[condition.setting] as SettingDef<unknown>;

const holds = (conditions: readonly Condition[]) =>
    conditions.every((condition) => getSetting(defOf(condition)) === condition.equals);

export const useConditions = (conditions: readonly Condition[] | undefined, whenEmpty: boolean): boolean => {
    const subscribe = useCallback(
        (onChange: () => void) => {
            const unsubscribers = (conditions ?? []).map((condition) => subscribeSetting(defOf(condition), onChange));
            return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
        },
        [conditions]
    );
    return useSyncExternalStore(subscribe, () => (conditions?.length ? holds(conditions) : whenEmpty));
};
