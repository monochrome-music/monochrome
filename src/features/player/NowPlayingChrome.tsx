import clsx from 'clsx';
import { Eye, EyeOff } from 'lucide-react';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { IconButton } from '@/ui';
import styles from './NowPlayingChrome.module.css';
import { useNowPlaying } from './nowPlayingStore';
import { useDragDismiss } from './useDragDismiss';

const REVEAL_TOP = 100;
const REVEAL_SPREAD = 150;

export function UiToggle({ overlay, idle }: { overlay: RefObject<HTMLElement | null>; idle: boolean }) {
    const hidden = useNowPlaying((state) => state.uiHidden);
    const [near, setNear] = useState(false);
    const self = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const element = overlay.current;
        if (!element || !hidden) return;
        const onMove = (event: MouseEvent) => {
            const rect = self.current?.getBoundingClientRect();
            if (!rect) return;
            const center = rect.left + rect.width / 2;
            setNear(event.clientY < REVEAL_TOP && Math.abs(event.clientX - center) < REVEAL_SPREAD);
        };
        const onLeave = () => setNear(false);
        element.addEventListener('mousemove', onMove);
        element.addEventListener('mouseleave', onLeave);
        return () => {
            element.removeEventListener('mousemove', onMove);
            element.removeEventListener('mouseleave', onLeave);
            setNear(false);
        };
    }, [overlay, hidden]);

    return (
        <div
            ref={self}
            className={clsx(styles.uiToggle, hidden && !near && styles.uiToggleHidden, idle && styles.idle)}
            data-idle-hold=""
        >
            <IconButton
                label={hidden ? 'Show UI' : 'Hide UI'}
                icon={hidden ? <Eye /> : <EyeOff />}
                variant="glass"
                round
                active={hidden}
                aria-pressed={hidden}
                onClick={() => useNowPlaying.getState().toggleUi()}
            />
        </div>
    );
}

export function DragHandle({ target, onDismiss }: { target: RefObject<HTMLElement | null>; onDismiss: () => void }) {
    const handlers = useDragDismiss(target, onDismiss);
    return <button type="button" className={styles.dragHandle} aria-label="Close now playing" {...handlers} />;
}
