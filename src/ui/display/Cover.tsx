import clsx from 'clsx';
import { Music } from 'lucide-react';
import styles from './Cover.module.css';
import { useImageRetry } from './useImageRetry';

interface CoverProps {
    src?: string | null;
    collage?: (string | null | undefined)[];
    alt?: string;
    round?: boolean;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'hero' | 'fill';
    eager?: boolean;
    className?: string;
}

function CoverImage({ src, alt, eager }: { src: string; alt: string; eager: boolean }) {
    const { attempt, failed, onError } = useImageRetry(src);
    if (failed) return <Music className={styles.placeholder} aria-hidden="true" />;
    return (
        <img
            key={attempt}
            src={src}
            alt={alt}
            className={styles.image}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={onError}
        />
    );
}

export function Cover({ src, collage, alt = '', round = false, size = 'fill', eager = false, className }: CoverProps) {
    const tiles = (collage ?? []).filter((tile): tile is string => Boolean(tile)).slice(0, 4);
    const useCollage = !src && tiles.length > 1;
    const single = src || tiles[0];

    return (
        <div
            className={clsx(styles.cover, styles[size], round && styles.round, useCollage && styles.collage, className)}
            data-count={useCollage ? tiles.length : undefined}
        >
            {useCollage ? (
                tiles.map((tile, index) => <CoverImage key={`${index}-${tile}`} src={tile} alt="" eager={eager} />)
            ) : single ? (
                <CoverImage key={single} src={single} alt={alt} eager={eager} />
            ) : (
                <Music className={styles.placeholder} aria-hidden="true" />
            )}
        </div>
    );
}
