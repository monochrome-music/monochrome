import clsx from 'clsx';
import { Folder } from 'lucide-react';
import { Cover } from '@/ui';
import styles from './Library.module.css';

export function FolderArt({ cover, size = 'fill' }: { cover: string | null; size?: 'fill' | 'hero' }) {
    if (cover) return <Cover src={cover} size={size} eager={size === 'hero'} />;
    return (
        <div className={clsx(styles.folderArt, size === 'hero' && styles.folderHero)}>
            <Folder aria-hidden="true" />
        </div>
    );
}
