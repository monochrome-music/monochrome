import { i18n } from '@/i18n';
import { encodeTrack } from '../storage/wire';
import type { Track, Unsubscribe } from '../types';
import {
    forgetParty,
    generateHostToken,
    getHostToken,
    getPartyMemberId,
    rememberHostToken,
    rememberPartyMemberId,
    stableMemberId,
} from './identity';
import { MESSAGE_LIMIT, playbackPayload, toMember, toMessage, toParty, toRequest } from './normalize';
import { PartyConnectionError, PartySocket } from './socket';
import { syncGuestPlayback } from './sync';
import type {
    MemberProfile,
    PartyState,
    PlaybackController,
    PlaybackEventSource,
    ServerMessage,
    WireParty,
    WireSnapshot,
} from './types';

const HOST_SYNC_MS = 2000;
const HEARTBEAT_MS = 30000;
const TYPING_THROTTLE_MS = 1500;
const TYPING_WINDOW_MS = 3000;

export interface PartyEnvironment {
    controller: PlaybackController;
    events: PlaybackEventSource;
    userId: string | null;
    profile: MemberProfile;
}

interface PartyListeners {
    onChange: (state: PartyState) => void;
    onEnded: () => void;
    onError?: (error: unknown) => void;
}

export class PartySession {
    private state: PartyState;
    private readonly cleanups: Unsubscribe[] = [];
    private syncing = false;
    private lastTypingPing = 0;
    private closed = false;

    constructor(
        private readonly socket: PartySocket,
        private readonly env: PartyEnvironment,
        snapshot: WireSnapshot & { party: WireParty },
        private readonly listeners: PartyListeners
    ) {
        this.state = {
            party: toParty(snapshot.party, []),
            role: 'guest',
            memberId: null,
            members: [],
            messages: [],
            requests: [],
        };
        this.apply(snapshot);
        this.cleanups.push(socket.onMessage((message) => this.receive(message)));
        const heartbeat = setInterval(() => {
            if (this.state.memberId) this.fire('heartbeat');
        }, HEARTBEAT_MS);
        this.cleanups.push(() => clearInterval(heartbeat));
        if (this.state.role === 'host') this.startHostSync();
    }

    get snapshot(): PartyState {
        return this.state;
    }

    blocksLocalPlayback(): boolean {
        return this.state.role === 'guest' && !this.state.party.isPlaying;
    }

    async syncNow(): Promise<void> {
        if (this.state.role !== 'guest' || this.syncing || this.closed) return;
        this.syncing = true;
        try {
            await syncGuestPlayback(this.env.controller, this.state.party);
        } catch (error) {
            this.listeners.onError?.(error);
        } finally {
            this.syncing = false;
        }
    }

    sendChat(content: string): void {
        const text = content.trim();
        if (!text) return;
        this.clearTyping();
        this.fire('chat', { content: text });
    }

    pingTyping(now = Date.now()): void {
        if (!this.state.memberId || now - this.lastTypingPing < TYPING_THROTTLE_MS) return;
        this.lastTypingPing = now;
        this.fire('typing', { typing_until: now + TYPING_WINDOW_MS });
    }

    clearTyping(): void {
        if (!this.state.memberId || this.lastTypingPing === 0) return;
        this.lastTypingPing = 0;
        this.fire('typing', { typing_until: 0 });
    }

    requestSong(track: Track): Promise<void> {
        return this.socket.send('request', { track: encodeTrack(track) });
    }

    async acceptRequest(requestId: string): Promise<void> {
        const request = this.state.requests.find((r) => r.id === requestId);
        if (!request || this.state.role !== 'host') return;
        this.env.controller.addToQueue(request.track);
        await this.socket.send('request:remove', { requestId: request.id });
    }

    async leave(end = this.state.role === 'host'): Promise<void> {
        if (this.closed) return;
        if (end || this.state.memberId) await this.socket.send('leave', { end }).catch(() => undefined);
        this.dispose();
    }

    dispose(): void {
        if (this.closed) return;
        this.closed = true;
        for (const cleanup of this.cleanups.splice(0)) cleanup();
        forgetParty(this.state.party.id);
        this.socket.close();
    }

    private fire(type: string, payload?: object): void {
        this.socket.send(type, payload).catch(() => undefined);
    }

    private startHostSync(): void {
        const push = () => {
            if (!this.closed) this.fire('playback', playbackPayload(this.env.controller.getSnapshot()));
        };
        const { events } = this.env;
        this.cleanups.push(events.onTrackStart(push), events.onPause(push), events.onResume(push), events.onSeek(push));
        const interval = setInterval(push, HOST_SYNC_MS);
        this.cleanups.push(() => clearInterval(interval));
    }

    private apply(snapshot: WireSnapshot): void {
        const members = Array.isArray(snapshot.members) ? snapshot.members.map(toMember) : this.state.members;
        this.state = {
            party: snapshot.party ? toParty(snapshot.party, members) : this.state.party,
            role: typeof snapshot.isHost === 'boolean' ? (snapshot.isHost ? 'host' : 'guest') : this.state.role,
            memberId: snapshot.memberId ?? this.state.memberId,
            members,
            messages: Array.isArray(snapshot.messages) ? snapshot.messages.map(toMessage) : this.state.messages,
            requests: Array.isArray(snapshot.requests) ? snapshot.requests.map(toRequest) : this.state.requests,
        };
    }

    private update(next: Partial<PartyState>): void {
        this.state = { ...this.state, ...next };
        this.listeners.onChange(this.state);
    }

    private receive(message: ServerMessage): void {
        if (this.closed || message.requestId) return;
        switch (message.type) {
            case 'snapshot':
                this.apply(message);
                this.listeners.onChange(this.state);
                return;
            case 'party':
                this.update({ party: toParty(message.party, this.state.members) });
                void this.syncNow();
                return;
            case 'members': {
                const members = message.members.map(toMember);
                this.update({ members, party: { ...this.state.party, hostName: this.hostName(members) } });
                return;
            }
            case 'message':
                this.update({ messages: [...this.state.messages, toMessage(message.message)].slice(-MESSAGE_LIMIT) });
                return;
            case 'requests':
                this.update({ requests: message.requests.map(toRequest) });
                return;
            case 'ended':
                void this.leave(false);
                this.listeners.onEnded();
                return;
            case 'error':
                return;
        }
    }

    private hostName(members: PartyState['members']): string | null {
        return members.find((member) => member.isHost)?.name.trim() || this.state.party.hostName;
    }
}

const expectSnapshot = (message: ServerMessage): WireSnapshot & { party: WireParty } => {
    const snapshot = message as WireSnapshot;
    if (!snapshot.party) throw new PartyConnectionError(i18n.t('engine.party.errors.unexpected'));
    return snapshot as WireSnapshot & { party: WireParty };
};

const closeOnFailure = async <T>(socket: PartySocket, task: () => Promise<T>): Promise<T> => {
    try {
        return await task();
    } catch (error) {
        socket.close();
        throw error;
    }
};

export const createParty = (
    env: PartyEnvironment,
    name: string,
    listeners: PartyListeners,
    socket = new PartySocket()
): Promise<PartySession> => {
    const hostToken = generateHostToken();
    return closeOnFailure(socket, async () => {
        const snapshot = expectSnapshot(
            await socket.request('create', {
                name,
                hostToken,
                memberId: stableMemberId(env.userId),
                userId: env.userId,
                profile: env.profile,
                playback: playbackPayload(env.controller.getSnapshot()),
            })
        );
        rememberHostToken(snapshot.party.id, hostToken);
        if (snapshot.memberId) rememberPartyMemberId(snapshot.party.id, snapshot.memberId);
        return new PartySession(socket, env, { ...snapshot, isHost: true }, listeners);
    });
};

export const joinParty = (
    env: PartyEnvironment,
    partyId: string,
    listeners: PartyListeners,
    socket = new PartySocket()
): Promise<PartySession> => {
    const hostToken = getHostToken(partyId);
    return closeOnFailure(socket, async () => {
        const snapshot = expectSnapshot(
            await socket.request('join', {
                partyId,
                memberId: getPartyMemberId(partyId) || stableMemberId(env.userId),
                hostToken,
                userId: env.userId,
                profile: env.profile,
            })
        );
        if (snapshot.memberId) rememberPartyMemberId(partyId, snapshot.memberId);
        const session = new PartySession(
            socket,
            env,
            { ...snapshot, isHost: snapshot.isHost === true || !!hostToken },
            listeners
        );
        if (session.snapshot.role === 'guest' && session.snapshot.party.currentTrack) await session.syncNow();
        return session;
    });
};
