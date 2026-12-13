import clsx from 'clsx';
import { Heart } from 'lucide-react';
import type { FavoriteItems, FavoriteKind } from '@/engine/types';
import { useIsFavorite } from '@/stores/library';
import { IconButton, type IconButtonProps } from '@/ui';
import { toggleLike } from './actions';
import styles from './LikeButton.module.css';

interface LikeButtonProps<K extends FavoriteKind> extends Pick<IconButtonProps, 'size' | 'variant' | 'className'> {
    kind: K;
    item: FavoriteItems[K];
    onToggle?: () => void;
}

export function LikeButton<K extends FavoriteKind>({
    kind,
    item,
    className,
    size = 'sm',
    variant,
    onToggle,
}: LikeButtonProps<K>) {
    const liked = useIsFavorite(kind, item.id);
    return (
        <IconButton
            label={liked ? 'Remove from Liked' : 'Add to Liked'}
            icon={<Heart className={clsx(liked && styles.filled)} />}
            size={size}
            variant={variant}
            active={liked}
            aria-pressed={liked}
            className={clsx(styles.like, liked && styles.liked, className)}
            onClick={(event) => {
                event.stopPropagation();
                void toggleLike(kind, item).then(onToggle);
            }}
        />
    );
}
