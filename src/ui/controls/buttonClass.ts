import clsx from 'clsx';
import styles from './Button.module.css';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonLook {
    variant?: ButtonVariant;
    size?: ButtonSize;
    pill?: boolean;
    fullWidth?: boolean;
    className?: string;
}

export const buttonClass = ({ variant = 'secondary', size = 'md', pill, fullWidth, className }: ButtonLook) =>
    clsx(styles.button, styles[variant], styles[size], pill && styles.pill, fullWidth && styles.fullWidth, className);
