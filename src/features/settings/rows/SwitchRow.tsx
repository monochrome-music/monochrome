import type { ReactNode } from 'react';
import { Switch } from '@/ui';
import { SettingRow } from './SettingRow';

interface SwitchRowProps {
    label: string;
    description?: ReactNode;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    disabled?: boolean;
}

export function SwitchRow({ label, description, checked, onCheckedChange, disabled }: SwitchRowProps) {
    return (
        <SettingRow label={label} description={description} disabled={disabled}>
            <Switch checked={checked} onCheckedChange={onCheckedChange} label={label} disabled={disabled} />
        </SettingRow>
    );
}
