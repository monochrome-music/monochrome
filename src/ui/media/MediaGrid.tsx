import clsx from 'clsx';
import type { ReactNode } from 'react';
import { StaggerContext, useStaggerGroup } from '../motion/stagger';
import styles from './MediaGrid.module.css';

interface MediaGridProps {
    children: ReactNode;
    dense?: boolean;
    className?: string;
}

export function MediaGrid({ children, dense = false, className }: MediaGridProps) {
    const stagger = useStaggerGroup();
    return (
        <StaggerContext value={stagger}>
            <div className={clsx(styles.grid, dense && styles.dense, className)}>{children}</div>
        </StaggerContext>
    );
}
