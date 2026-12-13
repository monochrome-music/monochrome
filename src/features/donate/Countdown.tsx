import { useEffect, useState } from 'react';
import { formatCountdown } from '@/engine/donations/format';
import styles from './Crypto.module.css';

const secondsUntil = (ends: number) => Math.max(0, (ends - Date.now()) / 1000);

export function Countdown({ ends }: { ends: number }) {
    const [left, setLeft] = useState(() => secondsUntil(ends));

    useEffect(() => {
        const tick = () => {
            const next = secondsUntil(ends);
            setLeft(next);
            if (!next) clearInterval(timer);
        };
        const timer = setInterval(tick, 1000);
        tick();
        return () => clearInterval(timer);
    }, [ends]);

    return (
        <span className={styles.countdown} title="Time left to send">
            {formatCountdown(left)}
        </span>
    );
}
