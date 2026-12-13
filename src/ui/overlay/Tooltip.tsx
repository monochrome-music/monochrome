import clsx from 'clsx';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Portal } from './Portal';
import styles from './Tooltip.module.css';
import { useAnchoredPosition, type Placement } from './useAnchoredPosition';

interface TooltipProps {
    content: ReactNode;
    children: ReactNode;
    placement?: Placement;
    delay?: number;
    className?: string;
}

export function Tooltip({ content, children, placement = 'top', delay = 400, className }: TooltipProps) {
    const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null);
    const [tip, setTip] = useState<HTMLDivElement | null>(null);
    const [open, setOpen] = useState(false);
    const [mounted, setMounted] = useState(false);
    const timer = useRef<number | undefined>(undefined);
    const id = useId();

    useAnchoredPosition(mounted ? tip : null, anchor, placement, 8);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    const show = () => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
            setMounted(true);
            setOpen(true);
        }, delay);
    };
    const hide = () => {
        window.clearTimeout(timer.current);
        setOpen(false);
    };

    return (
        <>
            <span
                ref={setAnchor}
                className={clsx(styles.anchor, className)}
                aria-describedby={open ? id : undefined}
                onPointerEnter={show}
                onPointerLeave={hide}
                onPointerDown={hide}
                onFocus={show}
                onBlur={hide}
                onKeyDown={(event) => event.key === 'Escape' && hide()}
            >
                {children}
            </span>
            {mounted && (
                <Portal>
                    <div
                        ref={setTip}
                        id={id}
                        role="tooltip"
                        className={styles.tooltip}
                        data-state={open ? 'open' : 'closed'}
                        data-placement={placement}
                        onAnimationEnd={() => !open && setMounted(false)}
                    >
                        {content}
                    </div>
                </Portal>
            )}
        </>
    );
}
