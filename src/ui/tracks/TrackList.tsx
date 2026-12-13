import clsx from 'clsx';
import type { ReactNode } from 'react';
import styles from './Track.module.css';

interface TrackListProps {
    children: ReactNode;
    showAlbum?: boolean;
    label?: string;
    className?: string;
}

export function TrackList({ children, showAlbum = false, label, className }: TrackListProps) {
    return (
        <div role="list" aria-label={label} className={clsx(styles.list, showAlbum && styles.withAlbum, className)}>
            {children}
        </div>
    );
}
