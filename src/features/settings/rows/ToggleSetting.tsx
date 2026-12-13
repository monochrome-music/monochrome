import { useSettingState } from '@/stores/settings';
import type { BoolSetting, RowFieldProps } from '../types';
import { SwitchRow } from './SwitchRow';

interface ToggleSettingProps extends RowFieldProps {
    name: BoolSetting;
}

export function ToggleSetting({ name, ...row }: ToggleSettingProps) {
    const [checked, setChecked] = useSettingState(name);
    return <SwitchRow {...row} checked={checked} onCheckedChange={setChecked} />;
}
