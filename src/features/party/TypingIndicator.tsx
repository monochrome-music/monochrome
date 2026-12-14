import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { typingMembers } from '@/engine/party/normalize';
import type { PartyMember } from '@/engine/party/types';
import { i18n } from '@/i18n';
import styles from './Chat.module.css';

interface TypingIndicatorProps {
    members: readonly PartyMember[];
    memberId: string | null;
}

const describe = (names: readonly string[]): string => {
    if (names.length === 1) return i18n.t('party.chat.typingOne', { name: names[0] });
    if (names.length === 2) return i18n.t('party.chat.typingTwo', { first: names[0], second: names[1] });
    return i18n.t('party.chat.typingMany', { name: names[0], count: names.length - 1 });
};

export function TypingIndicator({ members, memberId }: TypingIndicatorProps) {
    const { t } = useTranslation();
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
                    <span>{describe(typing.map((member) => member.name || t('party.guest')))}</span>
                </>
            )}
        </div>
    );
}
