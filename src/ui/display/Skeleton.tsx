import clsx from 'clsx';
import type { CSSProperties } from 'react';
import styles from './Skeleton.module.css';

interface SkeletonProps {
    width?: string;
    height?: string;
    radius?: 'sm' | 'md' | 'full';
    className?: string;
}

export function Skeleton({ width, height, radius = 'md', className }: SkeletonProps) {
    const style = { '--w': width, '--h': height } as CSSProperties;
    return <span className={clsx(styles.skeleton, styles[radius], className)} style={style} aria-hidden="true" />;
}
