import clsx from 'clsx';
import { m } from 'motion/react';
import type { MouseEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { Cover } from '../display/Cover';
import { PlayPauseIcon } from '../display/PlayPauseIcon';
import { useStaggerIn } from '../motion/stagger';
import styles from './MediaCard.module.css';

export interface MediaCardProps {
    title: string;
    titleIcon?: ReactNode;
    subtitle?: ReactNode;
    cover?: string | null;
    collage?: (string | null | undefined)[];
    coverSlot?: ReactNode;
    href?: string;
    onClick?: () => void;
    round?: boolean;
    compact?: boolean;
    onPlay?: () => void;
    playLabel?: string;
    isPlaying?: boolean;
    badge?: ReactNode;
    actions?: ReactNode;
    onContextMenu?: (event: MouseEvent) => void;
    className?: string;
}

function CardTitle({ title, href, onClick }: Pick<MediaCardProps, 'title' | 'href' | 'onClick'>) {
    if (href) {
        return (
            <Link href={href} className={styles.stretched}>
                {title}
            </Link>
        );
    }
    if (onClick) {
        return (
            <button type="button" className={styles.stretched} onClick={onClick}>
                {title}
            </button>
        );
    }
    return title;
}

export function MediaCard({
    title,
    titleIcon,
    subtitle,
    cover,
    collage,
    coverSlot,
    href,
    onClick,
    round = false,
    compact = false,
    onPlay,
    playLabel,
    isPlaying = false,
    badge,
    actions,
    onContextMenu,
    className,
}: MediaCardProps) {
    const { t } = useTranslation();
    const enter = useStaggerIn();
    return (
        <m.article
            {...enter}
            className={clsx(
                styles.card,
                round && styles.round,
                compact && styles.compact,
                isPlaying && styles.playing,
                className
            )}
            onContextMenu={onContextMenu}
        >
            <div className={styles.media}>
                {coverSlot ?? <Cover src={cover} collage={collage} round={round} className={styles.cover} />}
                {badge && <div className={styles.badge}>{badge}</div>}
                {actions && <div className={styles.actions}>{actions}</div>}
                {onPlay && (
                    <button
                        type="button"
                        className={styles.play}
                        aria-label={
                            playLabel ??
                            (isPlaying ? t('shell.ui.media.pause', { title }) : t('shell.ui.media.play', { title }))
                        }
                        onClick={onPlay}
                    >
                        <PlayPauseIcon playing={isPlaying} />
                    </button>
                )}
            </div>
            <div className={styles.info}>
                <h3 className={styles.title} title={title}>
                    {titleIcon}
                    <CardTitle title={title} href={href} onClick={onClick} />
                </h3>
                {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
            </div>
        </m.article>
    );
}
