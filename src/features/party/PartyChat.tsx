import { SendHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { isOwnMessage, senderKey } from '@/engine/party/chat';
import type { PartyState } from '@/engine/party/types';
import { useParty } from '@/stores/party';
import { ChatMessage } from './ChatMessage';
import { TypingIndicator } from './TypingIndicator';
import styles from './Chat.module.css';

const NEAR_BOTTOM = 80;

function MessageList({ messages, members, memberId }: Pick<PartyState, 'messages' | 'members' | 'memberId'>) {
    const { t } = useTranslation();
    if (messages.length === 0) return <p className={styles.empty}>{t('party.chat.empty')}</p>;
    return messages.map((message, index) => {
        const previous = messages[index - 1];
        return (
            <ChatMessage
                key={message.id}
                message={message}
                mine={isOwnMessage(message, memberId, members)}
                grouped={previous !== undefined && senderKey(previous) === senderKey(message)}
            />
        );
    });
}

export function PartyChat({ state }: { state: PartyState }) {
    const { t } = useTranslation();
    const { messages, members, memberId } = state;
    const [draft, setDraft] = useState('');
    const listRef = useRef<HTMLDivElement>(null);
    const pinned = useRef(true);
    const last = messages.at(-1);
    const lastMine = last ? isOwnMessage(last, memberId, members) : false;

    useLayoutEffect(() => {
        const list = listRef.current;
        if (list && (pinned.current || lastMine)) list.scrollTop = list.scrollHeight;
    }, [last?.id, lastMine]);

    const onScroll = () => {
        const list = listRef.current;
        if (list) pinned.current = list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM;
    };

    const onChange = (value: string) => {
        setDraft(value);
        if (value.trim()) useParty.getState().pingTyping();
        else useParty.getState().clearTyping();
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        const content = draft.trim();
        if (!content) return;
        setDraft('');
        useParty.getState().clearTyping();
        useParty.getState().sendChat(content);
    };

    return (
        <aside className={styles.chat} aria-label={t('party.chat.title')}>
            <header className={styles.head}>
                <h2>{t('party.chat.title')}</h2>
            </header>
            <div ref={listRef} className={styles.messages} onScroll={onScroll} aria-live="polite">
                <MessageList messages={messages} members={members} memberId={memberId} />
            </div>
            <TypingIndicator members={members} memberId={memberId} />
            <form className={styles.form} onSubmit={submit}>
                <input
                    className={styles.input}
                    value={draft}
                    onChange={(event) => onChange(event.target.value)}
                    placeholder={t('party.chat.placeholder')}
                    aria-label={t('party.chat.placeholder')}
                    autoComplete="off"
                    maxLength={500}
                />
                <button
                    type="submit"
                    className={styles.send}
                    aria-label={t('party.chat.send')}
                    disabled={!draft.trim()}
                >
                    <SendHorizontal />
                </button>
            </form>
        </aside>
    );
}
