import { useConditions } from '../conditions';
import type { SettingItem } from '../types';
import { NumberSetting } from './NumberSetting';
import { SelectSetting } from './SelectSetting';
import { SliderSetting } from './SliderSetting';
import { TextSetting } from './TextSetting';
import { ToggleSetting } from './ToggleSetting';

function ItemControl({ item, disabled }: { item: SettingItem; disabled: boolean }) {
    const common = { label: item.label, description: item.description, disabled };
    switch (item.kind) {
        case 'toggle':
            return <ToggleSetting name={item.setting} {...common} />;
        case 'select':
            return <SelectSetting name={item.setting} options={item.options} {...common} />;
        case 'slider':
            return (
                <SliderSetting
                    name={item.setting}
                    min={item.min}
                    max={item.max}
                    step={item.step}
                    format={item.format}
                    resettable={item.resettable}
                    {...common}
                />
            );
        case 'number':
            return (
                <NumberSetting
                    name={item.setting}
                    min={item.min}
                    max={item.max}
                    step={item.step}
                    unit={item.unit}
                    {...common}
                />
            );
        case 'text':
            return <TextSetting name={item.setting} placeholder={item.placeholder} secret={item.secret} {...common} />;
        case 'custom':
            return <item.Component />;
    }
}

export function SettingItemView({ item }: { item: SettingItem }) {
    const visible = useConditions(item.showWhen, true);
    const disabled = useConditions(item.disableWhen, false);
    if (!visible) return null;
    return <ItemControl item={item} disabled={disabled} />;
}
