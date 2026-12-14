import clsx from 'clsx';
import { Heart } from 'lucide-react';
import { m, type TargetAndTransition } from 'motion/react';
import { useTranslation } from 'react-i18next';
import type { FavoriteItems, FavoriteKind } from '@/engine/types';
import { useIsFavorite } from '@/stores/library';
import { IconButton, type IconButtonProps } from '@/ui';
import { toggleLike } from './actions';
import styles from './LikeButton.module.css';

const POP: TargetAndTransition = { scale: [1, 1.28, 1], transition: { duration: 0.32, ease: 'easeOut' } };
const REST: TargetAndTransition = { scale: 1 };

interface LikeButtonProps<K extends FavoriteKind> extends Pick<
    IconButtonProps,
    'size' | 'variant' | 'round' | 'className'
> {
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
    round,
    onToggle,
}: LikeButtonProps<K>) {
    const liked = useIsFavorite(kind, item.id);
    const { t } = useTranslation();
    return (
        <IconButton
            label={liked ? t('shared.like.remove') : t('shared.like.add')}
            icon={
                <m.span className={styles.icon} initial={false} animate={liked ? POP : REST}>
                    <Heart className={clsx(liked && styles.filled)} />
                </m.span>
            }
            size={size}
            variant={variant}
            round={round}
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
