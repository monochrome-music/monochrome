import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import type { MessageKey } from '@/i18n/keys';
import { usePlayer } from '@/stores/player';
import { useSetting } from '@/stores/settings';
import { Cover } from '@/ui';
import styles from './NowPlayingChrome.module.css';
import { useNowPlaying } from './nowPlayingStore';

const ACTION_LABELS: Record<string, MessageKey> = {
    exit: 'player.coverAction.exit',
    'hide-ui': 'player.coverAction.hideUi',
    'pause-resume': 'player.coverAction.pauseResume',
    next: 'player.coverAction.next',
    previous: 'player.coverAction.previous',
};

const runCoverAction = (action: string, exit: () => void) => {
    const player = usePlayer.getState();
    if (action === 'exit') exit();
    else if (action === 'hide-ui') useNowPlaying.getState().toggleUi();
    else if (action === 'pause-resume') void player.togglePlay();
    else if (action === 'next') void player.next();
    else if (action === 'previous') player.prev();
};

interface FullscreenArtworkProps {
    cover: string | null | undefined;
    className?: string;
    onExit: () => void;
}

export function FullscreenArtwork({ cover, className, onExit }: FullscreenArtworkProps) {
    const { t } = useTranslation();
    const action = useSetting('fullscreenCoverClickAction');
    const cd = useSetting('cdAlbumCover');
    const square = useSetting('fullscreenCoverNoRound');
    const paused = usePlayer((state) => state.status !== 'playing');
    const labelKey = ACTION_LABELS[action];
    const classes = clsx(
        className,
        styles.artwork,
        square && styles.square,
        cd && styles.disc,
        cd && paused && styles.discPaused
    );
    const content = (
        <>
            <Cover src={cover} size="fill" eager className={styles.image} />
            {cd && <span className={styles.discRing} aria-hidden="true" />}
        </>
    );
    if (!labelKey) return <div className={classes}>{content}</div>;
    return (
        <button
            type="button"
            className={classes}
            aria-label={t(labelKey)}
            onClick={() => runCoverAction(action, onExit)}
        >
            {content}
        </button>
    );
}
