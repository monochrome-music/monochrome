import { useEffect, useState } from 'react';
import { MAX_RETRIES, onWake, retryDelay } from './imageRetry';

interface RetryState {
    attempt: number;
    retries: number;
    wait: number | null;
    failed: boolean;
}

const INITIAL: RetryState = { attempt: 0, retries: 0, wait: null, failed: false };

export function useImageRetry(src: string) {
    const [state, setState] = useState(INITIAL);
    const { attempt, wait, failed } = state;

    useEffect(() => {
        if (wait === null) return;
        const id = setTimeout(() => setState((s) => ({ ...s, attempt: s.attempt + 1, wait: null })), wait);
        return () => clearTimeout(id);
    }, [wait, attempt]);

    useEffect(() => {
        if (!failed) return;
        return onWake(() =>
            setState((s) => ({ attempt: s.attempt + 1, retries: MAX_RETRIES, wait: null, failed: false }))
        );
    }, [failed]);

    const onError = () =>
        setState((s) => {
            const next = retryDelay(src, s.retries);
            return next === null ? { ...s, failed: true } : { ...s, retries: s.retries + 1, wait: next };
        });

    return { attempt, failed, onError };
}
