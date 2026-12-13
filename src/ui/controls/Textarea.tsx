import clsx from 'clsx';
import type { Ref, TextareaHTMLAttributes } from 'react';
import styles from './Input.module.css';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
    invalid?: boolean;
    ref?: Ref<HTMLTextAreaElement>;
}

export function Textarea({ invalid, className, ...rest }: TextareaProps) {
    return <textarea className={clsx(styles.textarea, className)} aria-invalid={invalid || undefined} {...rest} />;
}
