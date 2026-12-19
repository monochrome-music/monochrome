import { useTranslation } from 'react-i18next';
import { useExclusiveLock } from '@/stores/output';
import { useConditions } from '../conditions';
import { useLabel } from '../label';
import type { SettingItem } from '../types';
import { NumberSetting } from './NumberSetting';
import { SelectSetting } from './SelectSetting';
import { SliderSetting } from './SliderSetting';
import { TextSetting } from './TextSetting';
import { ToggleSetting } from './ToggleSetting';
import styles from './Rows.module.css';

function ItemControl({ item, disabled }: { item: SettingItem; disabled: boolean }) {
    const translate = useLabel();
    const common = {
        label: translate(item.label),
        description: item.description && translate(item.description),
        disabled,
    };
    switch (item.kind) {
        case 'toggle':
            return <ToggleSetting name={item.setting} {...common} />;
        case 'select':
            return (
                <SelectSetting
                    name={item.setting}
                    options={item.options.map((option) => ({ ...option, label: translate(option.label) }))}
                    {...common}
                />
            );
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
                    unit={item.unit && translate(item.unit)}
                    {...common}
                />
            );
        case 'text':
            return (
                <TextSetting
                    name={item.setting}
                    placeholder={item.placeholder && translate(item.placeholder)}
                    secret={item.secret}
                    {...common}
                />
            );
        case 'custom':
            return <item.Component />;
    }
}

export function SettingItemView({ item }: { item: SettingItem }) {
    const visible = useConditions(item.showWhen, true);
    const disabled = useConditions(item.disableWhen, false);
    const exclusive = useExclusiveLock();
    const { t } = useTranslation();
    if (!visible) return null;
    if (!item.exclusiveLock || !exclusive) return <ItemControl item={item} disabled={disabled} />;
    return (
        <div className={styles.locked}>
            <div className={styles.lockedControl} inert>
                <ItemControl item={item} disabled />
            </div>
            <span className={styles.lockNote}>{t('settings.audio.exclusiveMode.locked')}</span>
        </div>
    );
}
