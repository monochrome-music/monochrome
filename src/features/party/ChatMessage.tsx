import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { parseChatContent, type ChatSegment } from '@/engine/party/chat';
import type { PartyMessage } from '@/engine/party/types';
import styles from './Chat.module.css';

interface ChatMessageProps {
    message: PartyMessage;
    mine: boolean;
    grouped: boolean;
}

function ChatLink({ url }: { url: string }) {
    return (
        <a href={url} target="_blank" rel="noopener noreferrer" className={styles.link}>
            {url}
        </a>
    );
}

function Reveal({ label, open, children }: { label: string; open: boolean; children: ReactNode }) {
    const [shown, setShown] = useState(open);
    if (shown) return children;
    return (
        <button type="button" className={styles.reveal} onClick={() => setShown(true)}>
            {label}
        </button>
    );
}

function Segment({ segment, mine }: { segment: ChatSegment; mine: boolean }) {
    const { t } = useTranslation();
    switch (segment.kind) {
        case 'text':
            return segment.text;
        case 'link':
            return <ChatLink url={segment.url} />;
        case 'image':
            return (
                <>
                    <ChatLink url={segment.url} />
                    <Reveal label={t('party.chat.showImage')} open={mine}>
                        <a href={segment.url} target="_blank" rel="noopener noreferrer">
                            <img
                                src={segment.url}
                                alt=""
                                className={styles.media}
                                crossOrigin="anonymous"
                                referrerPolicy="no-referrer"
                                loading="lazy"
                            />
                        </a>
                    </Reveal>
                </>
            );
        case 'youtube':
            return (
                <>
                    <ChatLink url={segment.url} />
                    <iframe
                        className={clsx(styles.media, styles.embed)}
                        src={`https://www.youtube.com/embed/${segment.videoId}`}
                        title={t('party.chat.youtube')}
                        allowFullScreen
                    />
                </>
            );
        case 'video':
            return (
                <>
                    <ChatLink url={segment.url} />
                    <Reveal label={t('party.chat.showVideo')} open={mine}>
                        <video className={styles.media} src={segment.url} controls preload="metadata" />
                    </Reveal>
                </>
            );
        case 'tenor':
            return (
                <>
                    <ChatLink url={segment.url} />
                    <iframe
                        className={clsx(styles.media, styles.tenor)}
                        src={`https://tenor.com/embed/${segment.postId}`}
                        title={t('party.chat.gif')}
                    />
                </>
            );
    }
}

export function ChatMessage({ message, mine, grouped }: ChatMessageProps) {
    const { t } = useTranslation();
    return (
        <div className={styles.message} data-mine={mine ? '' : undefined} data-grouped={grouped ? '' : undefined}>
            {!grouped && !mine && <div className={styles.sender}>{message.senderName || t('party.guest')}</div>}
            <div className={styles.bubble}>
                {parseChatContent(message.content).map((segment, index) => (
                    <Segment key={index} segment={segment} mine={mine} />
                ))}
            </div>
        </div>
    );
}
