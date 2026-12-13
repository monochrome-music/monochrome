import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { copyText } from '@/lib/url';
import { toast } from '@/ui';
import styles from './Crypto.module.css';

interface CopyRowProps {
    label: string;
    value: string;
    name?: string;
    variant?: 'strong' | 'inline';
}

const COPIED_MS = 1200;

export function CopyRow({ label, value, name = label, variant }: CopyRowProps) {
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    const copy = async () => {
        if (!(await copyText(value))) return toast.error('Failed to copy');
        setCopied(true);
        toast.success(`${name} copied`);
    };

    return (
        <button
            type="button"
            className={clsx(styles.row, variant && styles[variant])}
            data-copied={copied || undefined}
            onClick={() => void copy()}
        >
            <span className={styles.rowLabel}>{label}</span>
            <span className={styles.rowValue}>{value}</span>
            <span className={styles.rowCopy}>{copied ? 'Copied' : 'Copy'}</span>
        </button>
    );
}
