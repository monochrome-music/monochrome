import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Spinner } from '@/ui';
import styles from './Donate.module.css';

interface ResultProps {
    kind: 'done' | 'dead' | 'busy';
    title: string;
    detail: string;
    children?: ReactNode;
}

const MARKS = { done: <Check />, dead: <X />, busy: <Spinner size="sm" label="" /> };

export function Result({ kind, title, detail, children }: ResultProps) {
    return (
        <div className={styles.result}>
            <span className={styles.mark} data-kind={kind} aria-hidden="true">
                {MARKS[kind]}
            </span>
            <div className={styles.resultText} role="status">
                <h2 className={styles.panelTitle}>{title}</h2>
                <p className={styles.panelDetail}>{detail}</p>
            </div>
            {children}
        </div>
    );
}
