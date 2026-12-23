import type { ComponentType } from 'react';
import type { SettingName, Settings } from '@/engine/storage/settings-schema';
import type { MessageKey } from '@/i18n/keys';

type NamesOf<T> = { [K in SettingName]: Settings[K] extends T ? K : never }[SettingName];

export type BoolSetting = NamesOf<boolean>;
export type NumberSetting = NamesOf<number>;
export type StringSetting = NamesOf<string>;

export type Condition = { [K in SettingName]: { setting: K; equals: Settings[K] } }[SettingName];

export interface Literal {
    text: string;
}

export type Label = MessageKey | Literal;

export interface SettingOption {
    value: string;
    label: Label;
    disabled?: boolean;
}

export interface RowFieldProps {
    label: string;
    description?: string;
    disabled?: boolean;
}

interface ItemBase {
    label: Label;
    description?: MessageKey;
    keywords?: MessageKey;
    showWhen?: Condition[];
    disableWhen?: Condition[];
    exclusiveLock?: boolean;
}

export type SettingItem =
    | (ItemBase & { kind: 'toggle'; setting: BoolSetting })
    | (ItemBase & { kind: 'select'; setting: StringSetting; options: readonly SettingOption[] })
    | (ItemBase & {
          kind: 'slider';
          setting: NumberSetting;
          min: number;
          max: number;
          step: number;
          format: (value: number) => string;
          resettable?: boolean;
      })
    | (ItemBase & {
          kind: 'number';
          setting: NumberSetting;
          min?: number;
          max?: number;
          step?: number;
          unit?: MessageKey;
      })
    | (ItemBase & { kind: 'text'; setting: StringSetting; placeholder?: Label; secret?: boolean })
    | (ItemBase & { kind: 'custom'; Component: ComponentType });

export interface SettingGroup {
    title: Label;
    items: readonly SettingItem[];
}

export const TAB_IDS = ['appearance', 'interface', 'audio', 'scrobbling', 'discord', 'downloads', 'system'] as const;
export type TabId = (typeof TAB_IDS)[number];

export interface SettingsTab {
    id: TabId;
    label: MessageKey;
    groups: readonly SettingGroup[];
}
