import { create } from 'zustand';
import { getMyProfile } from '@/engine/accounts/profile';
import { nicknameProfile, storeProfile } from '@/engine/party/identity';
import { defaultPartyName, joinPromptFor, resolveMemberProfile, type JoinPrompt } from '@/engine/party/profile';
import { createParty, joinParty, type PartyEnvironment, type PartySession } from '@/engine/party/session';
import type { PartyState, PlaybackController, PlaybackEventSource } from '@/engine/party/types';
import type { Profile, Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useAuth } from './auth';

type PartyStatus = 'idle' | 'connecting' | 'active';

interface PartyStoreState {
    status: PartyStatus;
    party: PartyState | null;
    ended: boolean;
    error: string | null;
    create: (name?: string) => Promise<string | null>;
    prepareJoin: (partyId: string) => Promise<JoinPrompt>;
    join: (partyId: string, nickname?: string) => Promise<boolean>;
    leave: (end?: boolean) => Promise<void>;
    sendChat: (content: string) => void;
    pingTyping: () => void;
    clearTyping: () => void;
    requestSong: (track: Track) => Promise<void>;
    acceptRequest: (requestId: string) => Promise<void>;
    dismissEnded: () => void;
}

interface Playback {
    controller: PlaybackController;
    events: PlaybackEventSource;
}

let playback: Playback | null = null;
let session: PartySession | null = null;

export const connectPartyPlayback = (next: Playback): void => {
    playback = next;
};

export const blocksLocalPlayback = (): boolean => session?.blocksLocalPlayback() ?? false;

const currentUserId = (): string | null => useAuth.getState().user?.id ?? null;

const loadProfile = async (): Promise<Profile | null> => (currentUserId() ? getMyProfile().catch(() => null) : null);

const environment = async (): Promise<PartyEnvironment> => {
    if (!playback) throw new Error(i18n.t('engine.party.playbackNotReady'));
    const userId = currentUserId();
    return { ...playback, userId, profile: resolveMemberProfile(userId, await loadProfile()) };
};

export const useParty = create<PartyStoreState>()((set, get) => {
    const listeners = {
        onChange: (party: PartyState) => set({ party }),
        onEnded: () => {
            session = null;
            set({ status: 'idle', party: null, ended: true });
        },
        onError: (error: unknown) => set({ error: errorMessage(error) }),
    };

    const adopt = (next: PartySession) => {
        session?.dispose();
        session = next;
        set({ status: 'active', party: next.snapshot, error: null, ended: false });
    };

    const fail = (error: unknown) => set({ status: session ? 'active' : 'idle', error: errorMessage(error) });

    return {
        status: 'idle',
        party: null,
        ended: false,
        error: null,

        create: async (name) => {
            if (get().status === 'connecting') return null;
            set({ status: 'connecting', error: null });
            try {
                const env = await environment();
                const title = name?.trim() || defaultPartyName(await loadProfile());
                const next = await createParty(env, title, listeners);
                adopt(next);
                return next.snapshot.party.id;
            } catch (error) {
                fail(error);
                return null;
            }
        },

        prepareJoin: async (partyId) => joinPromptFor(partyId, currentUserId(), await loadProfile()),

        join: async (partyId, nickname) => {
            if (session?.snapshot.party.id === partyId) return true;
            if (get().status === 'connecting') return false;
            set({ status: 'connecting', error: null });
            try {
                if (nickname !== undefined) storeProfile(currentUserId(), nicknameProfile(nickname));
                adopt(await joinParty(await environment(), partyId, listeners));
                return true;
            } catch (error) {
                fail(error);
                return false;
            }
        },

        leave: async (end) => {
            const current = session;
            session = null;
            set({ status: 'idle', party: null });
            await current?.leave(end);
        },

        sendChat: (content) => session?.sendChat(content),
        pingTyping: () => session?.pingTyping(),
        clearTyping: () => session?.clearTyping(),

        requestSong: async (track) => {
            await session?.requestSong(track);
        },

        acceptRequest: async (requestId) => {
            await session?.acceptRequest(requestId);
        },

        dismissEnded: () => set({ ended: false }),
    };
});
