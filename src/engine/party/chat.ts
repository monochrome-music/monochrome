import type { PartyMember, PartyMessage } from './types';

export type ChatSegment =
    | { kind: 'text'; text: string }
    | { kind: 'link'; url: string }
    | { kind: 'image'; url: string }
    | { kind: 'youtube'; url: string; videoId: string }
    | { kind: 'video'; url: string }
    | { kind: 'tenor'; url: string; postId: string };

const URL_PATTERN = /(https?:\/\/[^\s]+)/g;
const IMAGE = /\.(jpeg|jpg|gif|png|webp|svg)(\?.*)?$/i;
const VIDEO = /\.(mp4|webm|ogg)(\?.*)?$/i;
const YOUTUBE = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/i;

const classify = (url: string): ChatSegment => {
    if (IMAGE.test(url)) return { kind: 'image', url };
    const youtube = url.match(YOUTUBE);
    if (youtube?.[1]) return { kind: 'youtube', url, videoId: youtube[1] };
    if (VIDEO.test(url)) return { kind: 'video', url };
    if (url.includes('tenor.com/view/')) return { kind: 'tenor', url, postId: url.split('-').pop() ?? '' };
    return { kind: 'link', url };
};

export const parseChatContent = (content: string): ChatSegment[] =>
    content
        .split(URL_PATTERN)
        .filter(Boolean)
        .map((part) => (/^https?:\/\//.test(part) ? classify(part) : { kind: 'text', text: part }));

export const isOwnMessage = (
    message: PartyMessage,
    selfId: string | null,
    members: readonly PartyMember[]
): boolean => {
    if (message.senderId !== null) return message.senderId === selfId;
    const me = members.find((member) => member.id === selfId);
    return !!me?.name && message.senderName === me.name;
};

export const senderKey = (message: PartyMessage): string => message.senderId ?? message.senderName;
