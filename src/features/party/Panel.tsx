import clsx from 'clsx';
import type { ReactNode } from 'react';
import styles from './Party.module.css';

interface PanelProps {
    title: string;
    count?: number;
    children: ReactNode;
    className?: string;
}

export function Panel({ title, count, children, className }: PanelProps) {
    return (
        <section className={clsx(styles.panel, className)} aria-label={title}>
            <header className={styles.panelHead}>
                <h2>{title}</h2>
                {count !== undefined && <span className={styles.count}>{count}</span>}
            </header>
            {children}
        </section>
    );
}
