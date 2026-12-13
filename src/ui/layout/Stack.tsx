import clsx from 'clsx';
import type { CSSProperties, HTMLAttributes } from 'react';
import styles from './Stack.module.css';

type Space = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 8 | 12 | 16;

interface StackProps extends Omit<HTMLAttributes<HTMLDivElement>, 'style'> {
    direction?: 'row' | 'column';
    gap?: Space;
    align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline';
    justify?: 'start' | 'center' | 'end' | 'between';
    wrap?: boolean;
}

const FLEX: Partial<Record<string, string>> = {
    start: 'flex-start',
    end: 'flex-end',
    between: 'space-between',
    center: 'center',
};

export function Stack({ direction = 'column', gap = 4, align, justify, wrap = false, className, ...rest }: StackProps) {
    const vars = {
        '--stack-gap': `var(--space-${gap})`,
        '--stack-align': align && (FLEX[align] ?? align),
        '--stack-justify': justify && FLEX[justify],
    } as CSSProperties;
    return (
        <div
            className={clsx(styles.stack, direction === 'row' && styles.row, wrap && styles.wrap, className)}
            style={vars}
            {...rest}
        />
    );
}

export function Spacer() {
    return <div className={styles.spacer} aria-hidden="true" />;
}
