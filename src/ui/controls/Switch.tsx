import { Switch as BaseSwitch } from '@base-ui/react/switch';
import clsx from 'clsx';
import styles from './Switch.module.css';

interface SwitchProps extends Omit<BaseSwitch.Root.Props, 'checked' | 'onCheckedChange' | 'className' | 'render'> {
    checked: boolean;
    onCheckedChange?: (checked: boolean) => void;
    label?: string;
    size?: 'sm' | 'md';
    className?: string;
}

export function Switch({ checked, onCheckedChange, label, size = 'md', className, ...rest }: SwitchProps) {
    return (
        <BaseSwitch.Root
            checked={checked}
            onCheckedChange={(next) => onCheckedChange?.(next)}
            aria-label={label}
            className={clsx(styles.switch, styles[size], className)}
            {...rest}
        >
            <BaseSwitch.Thumb className={styles.thumb} />
        </BaseSwitch.Root>
    );
}
