import type { ReactNode } from 'react';
import styles from './Library.module.css';

export function CreateCard({ icon, title, onClick }: { icon: ReactNode; title: string; onClick: () => void }) {
    return (
        <button type="button" className={styles.createCard} onClick={onClick}>
            <span className={styles.createArt} aria-hidden="true">
                {icon}
            </span>
            <span className={styles.createTitle}>{title}</span>
        </button>
    );
}
