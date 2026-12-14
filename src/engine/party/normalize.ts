import { i18n } from '@/i18n';
import { decodeTrack, encodeTrack } from '../storage/wire';
import type {
    Party,
    PartyMember,
    PartyMessage,
    PartyRequest,
    PlaybackSnapshot,
    WireMember,
    WireMessage,
    WireParty,
    WirePlayback,
    WireRequest,
} from './types';

export const MESSAGE_LIMIT = 100;

export const toParty = (raw: WireParty, members: readonly PartyMember[]): Party => {
    const host = members.find((member) => member.isHost)?.name.trim();
    const record = raw.expand?.host;
    return {
        id: raw.id,
        name: raw.name,
        hostName: host || record?.display_name?.trim() || record?.username?.trim() || null,
        currentTrack: raw.current_track ? decodeTrack(raw.current_track) : null,
        isPlaying: Boolean(raw.is_playing),
        playbackTime: Number(raw.playback_time) || 0,
        playbackTimestamp: Number(raw.playback_timestamp) || 0,
    };
};

export const toMember = (raw: WireMember): PartyMember => ({
    id: raw.id,
    name: raw.name || i18n.t('engine.party.guest'),
    avatarUrl: raw.avatar_url || '',
    isHost: Boolean(raw.is_host),
    typingUntil: typeof raw.typing_until === 'number' ? raw.typing_until : 0,
});

let messageSeq = 0;

export const toMessage = (raw: WireMessage): PartyMessage => ({
    id: raw.id !== undefined ? String(raw.id) : `local_${++messageSeq}`,
    content: raw.content ?? '',
    senderName: raw.sender_name || i18n.t('engine.party.guest'),
    senderId: raw.member_id ?? raw.sender_id ?? null,
});

export const toRequest = (raw: WireRequest): PartyRequest => ({
    id: String(raw.id),
    track: decodeTrack(raw.track),
    requestedBy: raw.requested_by || i18n.t('engine.party.member'),
});

export const sortMembers = (members: readonly PartyMember[]): PartyMember[] =>
    [...members].sort((a, b) => Number(b.isHost) - Number(a.isHost));

export const typingMembers = (members: readonly PartyMember[], selfId: string | null, now = Date.now()) =>
    members.filter((member) => member.id !== selfId && member.typingUntil > now);

export const playbackPayload = (snapshot: PlaybackSnapshot, now = Date.now()): WirePlayback => ({
    current_track: snapshot.track ? encodeTrack(snapshot.track) : null,
    is_playing: snapshot.track ? snapshot.isPlaying : false,
    playback_time: snapshot.positionSec || 0,
    playback_timestamp: now,
    queue: snapshot.queue.map(encodeTrack),
});
