import clsx from 'clsx';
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

function Segment({ segment }: { segment: ChatSegment }) {
    switch (segment.kind) {
        case 'text':
            return segment.text;
        case 'link':
            return <ChatLink url={segment.url} />;
        case 'image':
            return (
                <>
                    <ChatLink url={segment.url} />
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
                </>
            );
        case 'youtube':
            return (
                <>
                    <ChatLink url={segment.url} />
                    <iframe
                        className={clsx(styles.media, styles.embed)}
                        src={`https://www.youtube.com/embed/${segment.videoId}`}
                        title="YouTube video"
                        allowFullScreen
                    />
                </>
            );
        case 'video':
            return (
                <>
                    <ChatLink url={segment.url} />
                    <video className={styles.media} src={segment.url} controls preload="metadata" />
                </>
            );
        case 'tenor':
            return (
                <>
                    <ChatLink url={segment.url} />
                    <iframe
                        className={clsx(styles.media, styles.tenor)}
                        src={`https://tenor.com/embed/${segment.postId}`}
                        title="GIF"
                    />
                </>
            );
    }
}

export function ChatMessage({ message, mine, grouped }: ChatMessageProps) {
    return (
        <div className={styles.message} data-mine={mine ? '' : undefined} data-grouped={grouped ? '' : undefined}>
            {!grouped && !mine && <div className={styles.sender}>{message.senderName || 'Guest'}</div>}
            <div className={styles.bubble}>
                {parseChatContent(message.content).map((segment, index) => (
                    <Segment key={index} segment={segment} />
                ))}
            </div>
        </div>
    );
}
