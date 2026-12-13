import { Avatar as BaseAvatar } from '@base-ui/react/avatar';
import clsx from 'clsx';
import styles from './Avatar.module.css';
import { useImageRetry } from './useImageRetry';

interface AvatarProps {
    src?: string | null;
    name: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    className?: string;
}

function AvatarFallback({ initial }: { initial: string }) {
    return <BaseAvatar.Fallback aria-hidden="true">{initial}</BaseAvatar.Fallback>;
}

function AvatarImage({ src, initial }: { src: string; initial: string }) {
    const { attempt, failed, onError } = useImageRetry(src);
    if (failed) return <AvatarFallback initial={initial} />;
    return (
        <BaseAvatar.Image
            key={attempt}
            src={src}
            alt=""
            className={styles.image}
            referrerPolicy="no-referrer"
            onLoadingStatusChange={(status) => {
                if (status === 'error') onError();
            }}
        />
    );
}

export function Avatar({ src, name, size = 'md', className }: AvatarProps) {
    const initial = name.trim().charAt(0).toUpperCase() || '?';

    return (
        <BaseAvatar.Root className={clsx(styles.avatar, styles[size], className)} role="img" aria-label={name}>
            {src ? <AvatarImage key={src} src={src} initial={initial} /> : <AvatarFallback initial={initial} />}
        </BaseAvatar.Root>
    );
}
