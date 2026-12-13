import type { ComponentType } from 'react';
import type { SettingName, Settings } from '@/engine/storage/settings-schema';
import type { SelectOption } from '@/ui';

type NamesOf<T> = { [K in SettingName]: Settings[K] extends T ? K : never }[SettingName];

export type BoolSetting = NamesOf<boolean>;
export type NumberSetting = NamesOf<number>;
export type StringSetting = NamesOf<string>;

export type Condition = { [K in SettingName]: { setting: K; equals: Settings[K] } }[SettingName];

export interface RowFieldProps {
    label: string;
    description?: string;
    disabled?: boolean;
}

interface ItemBase {
    label: string;
    description?: string;
    keywords?: string;
    showWhen?: Condition[];
    disableWhen?: Condition[];
}

export type SettingItem =
    | (ItemBase & { kind: 'toggle'; setting: BoolSetting })
    | (ItemBase & { kind: 'select'; setting: StringSetting; options: SelectOption[] })
    | (ItemBase & {
          kind: 'slider';
          setting: NumberSetting;
          min: number;
          max: number;
          step: number;
          format: (value: number) => string;
          resettable?: boolean;
      })
    | (ItemBase & { kind: 'number'; setting: NumberSetting; min?: number; max?: number; step?: number; unit?: string })
    | (ItemBase & { kind: 'text'; setting: StringSetting; placeholder?: string; secret?: boolean })
    | (ItemBase & { kind: 'custom'; Component: ComponentType });

export interface SettingGroup {
    title: string;
    items: readonly SettingItem[];
}

export const TAB_IDS = ['appearance', 'interface', 'audio', 'scrobbling', 'downloads', 'system'] as const;
export type TabId = (typeof TAB_IDS)[number];

export interface SettingsTab {
    id: TabId;
    label: string;
    groups: readonly SettingGroup[];
}
