import { useEffect, useState } from 'react';
import { typingMembers } from '@/engine/party/normalize';
import type { PartyMember } from '@/engine/party/types';
import styles from './Chat.module.css';

interface TypingIndicatorProps {
    members: readonly PartyMember[];
    memberId: string | null;
}

const describe = (names: readonly string[]): string => {
    if (names.length === 1) return `${names[0]} is typing…`;
    if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
    return `${names[0]} and ${names.length - 1} others are typing…`;
};

export function TypingIndicator({ members, memberId }: TypingIndicatorProps) {
    const [now, setNow] = useState(() => Date.now());
    const typing = typingMembers(members, memberId, now);
    const expiry = typing.length ? Math.min(...typing.map((member) => member.typingUntil)) : 0;

    useEffect(() => {
        if (!expiry) return;
        const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, expiry - Date.now()) + 50);
        return () => window.clearTimeout(timer);
    }, [expiry]);

    return (
        <div className={styles.typing} aria-live="polite">
            {typing.length > 0 && (
                <>
                    <span className={styles.dots} aria-hidden="true">
                        <span />
                        <span />
                        <span />
                    </span>
                    <span>{describe(typing.map((member) => member.name || 'Guest'))}</span>
                </>
            )}
        </div>
    );
}
