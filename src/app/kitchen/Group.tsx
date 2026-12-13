import type { ReactNode } from 'react';
import styles from './Kitchen.module.css';

export function Group({ title, children, column = false }: { title: string; children: ReactNode; column?: boolean }) {
    return (
        <div className={styles.group}>
            <h3 className={styles.groupTitle}>{title}</h3>
            <div className={column ? styles.column : styles.row}>{children}</div>
        </div>
    );
}
