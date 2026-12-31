import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import styles from './Marquee.module.css';

const PIXELS_PER_SECOND = 40;
const HOLD_SHARE = 0.2;
const MIN_SECONDS = 5;

export function Marquee({ children }: { children: string }) {
    const outer = useRef<HTMLSpanElement>(null);
    const inner = useRef<HTMLSpanElement>(null);
    const [shift, setShift] = useState(0);

    useLayoutEffect(() => {
        const box = outer.current;
        const text = inner.current;
        if (!box || !text) return;
        const measure = () => {
            const overflow = text.offsetWidth - box.clientWidth;
            const direction = getComputedStyle(box).direction === 'rtl' ? 1 : -1;
            setShift(overflow > 1 ? overflow * direction : 0);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        observer.observe(text);
        return () => observer.disconnect();
    }, [children]);

    const seconds = Math.max(MIN_SECONDS, Math.abs(shift) / PIXELS_PER_SECOND / (1 - HOLD_SHARE));
    const style = shift ? ({ '--shift': `${shift}px`, '--time': `${seconds}s` } as CSSProperties) : undefined;

    return (
        <span ref={outer} className={styles.outer} title={shift ? children : undefined}>
            <span
                key={children}
                ref={inner}
                className={styles.inner}
                data-moving={shift ? '' : undefined}
                style={style}
            >
                {children}
            </span>
        </span>
    );
}
