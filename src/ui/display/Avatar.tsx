import clsx from 'clsx';
import styles from './Avatar.module.css';
import { useImageRetry } from './useImageRetry';

interface AvatarProps {
    src?: string | null;
    name: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    className?: string;
}

function AvatarImage({ src, initial }: { src: string; initial: string }) {
    const { attempt, failed, onError } = useImageRetry(src);
    if (failed) return <span aria-hidden="true">{initial}</span>;
    return (
        <img key={attempt} src={src} alt="" className={styles.image} referrerPolicy="no-referrer" onError={onError} />
    );
}

export function Avatar({ src, name, size = 'md', className }: AvatarProps) {
    const initial = name.trim().charAt(0).toUpperCase() || '?';

    return (
        <span className={clsx(styles.avatar, styles[size], className)} role="img" aria-label={name}>
            {src ? <AvatarImage key={src} src={src} initial={initial} /> : <span aria-hidden="true">{initial}</span>}
        </span>
    );
}
