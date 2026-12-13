import clsx from 'clsx';
import type { ReactNode } from 'react';
import styles from './MediaGrid.module.css';

interface MediaGridProps {
    children: ReactNode;
    dense?: boolean;
    className?: string;
}

export function MediaGrid({ children, dense = false, className }: MediaGridProps) {
    return <div className={clsx(styles.grid, dense && styles.dense, className)}>{children}</div>;
}
