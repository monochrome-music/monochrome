import type { Track } from '../types';
import type { StoredTrack } from '../storage/stored';

export type { PlaybackEventSource } from '../scrobble/types';

export interface PlaybackSnapshot {
    track: Track | null;
    queue: readonly Track[];
    isPlaying: boolean;
    positionSec: number;
}

export interface PlaybackController {
    getSnapshot(): PlaybackSnapshot;
    playQueue(tracks: readonly Track[], index: number, startSec?: number): Promise<void>;
    addToQueue(track: Track): void;
    pause(): void;
    resume(): Promise<void>;
    seek(positionSec: number): void;
}

export interface MemberProfile {
    name: string;
    avatar_url: string;
}

export interface WirePlayback {
    current_track: StoredTrack | null;
    is_playing: boolean;
    playback_time: number;
    playback_timestamp: number;
    queue?: StoredTrack[];
}

export interface WireParty extends WirePlayback {
    id: string;
    name: string;
    expand?: { host?: { display_name?: string | null; username?: string | null } };
}

export interface WireMember {
    id: string;
    name?: string | null;
    avatar_url?: string | null;
    is_host?: boolean;
    typing_until?: number | null;
}

export interface WireMessage {
    id?: string | number;
    content: string;
    sender_name?: string | null;
    member_id?: string | null;
    sender_id?: string | null;
    created?: string | number;
}

export interface WireRequest {
    id: string | number;
    track: StoredTrack;
    requested_by?: string | null;
}

export interface WireSnapshot {
    party?: WireParty;
    members?: WireMember[];
    messages?: WireMessage[];
    requests?: WireRequest[];
    memberId?: string;
    isHost?: boolean;
}

export type ServerMessage =
    | ({ type: 'snapshot'; requestId?: string } & WireSnapshot)
    | { type: 'party'; party: WireParty; requestId?: string }
    | { type: 'members'; members: WireMember[]; requestId?: string }
    | { type: 'message'; message: WireMessage; requestId?: string }
    | { type: 'requests'; requests: WireRequest[]; requestId?: string }
    | { type: 'ended'; requestId?: string }
    | { type: 'error'; error?: string; requestId?: string };

export interface Party {
    id: string;
    name: string;
    hostName: string | null;
    currentTrack: Track | null;
    isPlaying: boolean;
    playbackTime: number;
    playbackTimestamp: number;
}

export interface PartyMember {
    id: string;
    name: string;
    avatarUrl: string;
    isHost: boolean;
    typingUntil: number;
}

export interface PartyMessage {
    id: string;
    content: string;
    senderName: string;
    senderId: string | null;
}

export interface PartyRequest {
    id: string;
    track: Track;
    requestedBy: string;
}

type PartyRole = 'host' | 'guest';

export interface PartyState {
    party: Party;
    role: PartyRole;
    memberId: string | null;
    members: PartyMember[];
    messages: PartyMessage[];
    requests: PartyRequest[];
}
