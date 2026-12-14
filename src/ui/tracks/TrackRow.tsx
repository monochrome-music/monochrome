import clsx from 'clsx';
import { Ellipsis, Square, SquareCheck } from 'lucide-react';
import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ExplicitBadge } from '../display/Badge';
import { Cover } from '../display/Cover';
import { PlayingIndicator } from '../display/PlayingIndicator';
import { PlayPauseIcon } from '../display/PlayPauseIcon';
import { MenuPopover } from '../overlay/MenuPopover';
import type { Anchor } from '../overlay/useAnchoredPosition';
import styles from './Track.module.css';
import { isInteractive, outsideRow, useRowPress } from './useRowPress';

interface TrackRowProps {
    title: string;
    index?: number;
    cover?: string | null;
    explicit?: boolean;
    badges?: ReactNode;
    artists?: ReactNode;
    album?: ReactNode;
    duration?: string;
    active?: boolean;
    playing?: boolean;
    unavailable?: boolean;
    selected?: boolean;
    selecting?: boolean;
    onSelect?: (event: MouseEvent) => void;
    onLongPress?: () => void;
    tooltip?: string;
    onPlay?: () => void;
    actions?: ReactNode;
    leading?: ReactNode;
    menuButton?: boolean;
    renderMenu?: () => ReactNode;
    menuLabel?: string;
    className?: string;
}

interface LeadIconProps {
    title: string;
    index?: number;
    cover?: string | null;
    active: boolean;
    playing: boolean;
    selected: boolean;
    selecting: boolean;
    onSelect?: (event: MouseEvent) => void;
}

function LeadIcon({ title, index, cover, active, playing, selected, selecting, onSelect }: LeadIconProps) {
    const { t } = useTranslation();
    if (selecting) {
        return (
            <button
                type="button"
                role="checkbox"
                aria-checked={selected}
                aria-label={t('shell.ui.track.select', { title })}
                className={clsx(styles.check, selected && styles.checked)}
                onClick={onSelect}
            >
                {selected ? <SquareCheck /> : <Square />}
            </button>
        );
    }
    if (cover !== undefined) return <Cover src={cover} size="sm" />;
    if (active) return <PlayingIndicator paused={!playing} />;
    return <span className={styles.index}>{index}</span>;
}

function TrackLead({ play, ...icon }: LeadIconProps & { play?: () => void }) {
    const { t } = useTranslation();
    const playing = icon.active && icon.playing;
    return (
        <div className={styles.lead}>
            <LeadIcon {...icon} />
            {play && !icon.selecting && (
                <button
                    type="button"
                    tabIndex={-1}
                    className={clsx(styles.leadPlay, icon.cover !== undefined && styles.onCover)}
                    aria-label={
                        playing
                            ? t('shell.ui.media.pause', { title: icon.title })
                            : t('shell.ui.media.play', { title: icon.title })
                    }
                    onClick={play}
                >
                    <PlayPauseIcon playing={playing} />
                </button>
            )}
        </div>
    );
}

function TrackMain({
    title,
    explicit,
    badges,
    artists,
}: Pick<TrackRowProps, 'title' | 'explicit' | 'badges' | 'artists'>) {
    return (
        <div className={styles.main}>
            <div className={styles.titleLine}>
                <span className={styles.title} title={title}>
                    {title}
                </span>
                {explicit && <ExplicitBadge />}
                {badges}
            </div>
            {artists && <div className={styles.artists}>{artists}</div>}
        </div>
    );
}

export function TrackRow({
    title,
    index,
    cover,
    explicit = false,
    badges,
    artists,
    album,
    duration,
    active = false,
    playing = false,
    unavailable = false,
    selected = false,
    selecting = false,
    onSelect,
    onLongPress,
    tooltip,
    onPlay,
    actions,
    leading,
    menuButton = true,
    renderMenu,
    menuLabel,
    className,
}: TrackRowProps) {
    const { t } = useTranslation();
    const [menuAnchor, setMenuAnchor] = useState<Anchor>(null);
    const pressHandlers = useRowPress({
        disabled: unavailable,
        hasMenu: renderMenu !== undefined,
        onLongPress,
        openMenu: setMenuAnchor,
    });

    const play = () => {
        if (!unavailable) onPlay?.();
    };
    const onClick = (event: MouseEvent<HTMLDivElement>) => {
        if (!isInteractive(event.target) && !outsideRow(event) && event.detail <= 1) play();
    };
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) play();
    };

    return (
        <div
            role="listitem"
            tabIndex={0}
            aria-current={active || undefined}
            aria-disabled={unavailable || undefined}
            title={tooltip}
            className={clsx(
                styles.row,
                active && styles.active,
                selected && styles.selected,
                unavailable && styles.unavailable,
                className
            )}
            onClick={onClick}
            onKeyDown={onKeyDown}
            {...pressHandlers}
        >
            {leading}
            <TrackLead
                title={title}
                index={index}
                cover={cover}
                active={active}
                playing={playing}
                selected={selected}
                selecting={selecting}
                onSelect={onSelect}
                play={onPlay && !unavailable ? play : undefined}
            />
            <TrackMain title={title} explicit={explicit} badges={badges} artists={artists} />
            {album !== undefined && <div className={styles.album}>{album}</div>}
            <div className={styles.duration}>{duration}</div>
            <div className={styles.actions}>
                {actions}
                {renderMenu && menuButton && (
                    <button
                        type="button"
                        className={styles.menuButton}
                        aria-label={menuLabel ?? t('shell.ui.track.moreOptions')}
                        aria-haspopup="menu"
                        aria-expanded={menuAnchor !== null}
                        onClick={(event) => setMenuAnchor(event.currentTarget)}
                    >
                        <Ellipsis />
                    </button>
                )}
            </div>
            {renderMenu && (
                <MenuPopover
                    open={menuAnchor !== null}
                    anchor={menuAnchor}
                    placement="bottom-end"
                    label={menuLabel ?? t('shell.ui.track.moreOptions')}
                    onClose={() => setMenuAnchor(null)}
                >
                    {renderMenu()}
                </MenuPopover>
            )}
        </div>
    );
}
