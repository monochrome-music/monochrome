import { create } from 'zustand';
import { getSetting, setSetting, subscribeSetting, type SettingDef } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { AudioscrobblerId } from '@/engine/scrobble/audioscrobbler';
import { awaitAuthorization } from '@/engine/scrobble/auth';
import { AUDIOSCROBBLERS, lastfm, listenbrainz, maloja } from '@/engine/scrobble/services';
import { SESSIONS } from '@/engine/scrobble/settings';
import type { ScrobbleServiceId } from '@/engine/scrobble/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';

type ConnectPhase = 'idle' | 'opening' | 'waiting';

export interface ServiceStatus {
    connected: boolean;
    active: boolean;
    username: string | null;
    phase: ConnectPhase;
    error: string | null;
}

interface ScrobbleState {
    services: Record<ScrobbleServiceId, ServiceStatus>;
    lastfmPasswordFallback: boolean;
    connect: (id: AudioscrobblerId, popup: Window | null) => Promise<void>;
    cancelConnect: (id: AudioscrobblerId) => void;
    loginLastfm: (username: string, password: string) => Promise<void>;
    disconnect: (id: ScrobbleServiceId) => void;
    setLastfmCustomCredentials: (credentials: { apiKey: string; apiSecret: string } | null) => void;
    setLastfmUseCustomCredentials: (enabled: boolean) => void;
    reportError: (id: ScrobbleServiceId, error: unknown) => void;
    clearError: (id: ScrobbleServiceId) => void;
}

const IDS: readonly ScrobbleServiceId[] = ['lastfm', 'librefm', 'sonosphere', 'listenbrainz', 'maloja'];

const readStatus = (id: ScrobbleServiceId): Pick<ServiceStatus, 'connected' | 'active' | 'username'> => {
    if (id === 'listenbrainz') {
        return { connected: !!getSetting(SETTINGS.listenbrainzToken), active: listenbrainz.isActive(), username: null };
    }
    if (id === 'maloja') {
        const configured = !!getSetting(SETTINGS.malojaToken) && !!getSetting(SETTINGS.malojaCustomUrl);
        return { connected: configured, active: maloja.isActive(), username: null };
    }
    const service = AUDIOSCROBBLERS[id];
    return { connected: service.isConnected(), active: service.isActive(), username: service.session()?.name ?? null };
};

const servicesBy = (status: (id: ScrobbleServiceId) => ServiceStatus) =>
    Object.fromEntries(IDS.map((id) => [id, status(id)])) as Record<ScrobbleServiceId, ServiceStatus>;

const initialServices = () => servicesBy((id) => ({ ...readStatus(id), phase: 'idle', error: null }));

const WATCHED: readonly SettingDef<unknown>[] = [
    SETTINGS.lastfm,
    SETTINGS.librefm,
    SETTINGS.sonosphere,
    SETTINGS.listenbrainz,
    SETTINGS.listenbrainzToken,
    SETTINGS.maloja,
    SETTINGS.malojaToken,
    SETTINGS.malojaCustomUrl,
    SESSIONS.lastfm,
    SESSIONS.librefm,
    SESSIONS.sonosphere,
] as readonly SettingDef<unknown>[];

const pending = new Map<AudioscrobblerId, AbortController>();

export const useScrobble = create<ScrobbleState>()((set, get) => {
    const patch = (id: ScrobbleServiceId, next: Partial<ServiceStatus>) =>
        set((state) => ({ services: { ...state.services, [id]: { ...state.services[id], ...next } } }));

    const refresh = () =>
        set((state) => ({
            services: servicesBy((id) => ({ ...state.services[id], ...readStatus(id) })),
        }));

    for (const def of WATCHED) subscribeSetting(def, refresh);

    return {
        services: initialServices(),
        lastfmPasswordFallback: false,

        connect: async (id, popup) => {
            if (!popup) {
                patch(id, { error: i18n.t('engine.scrobble.popupBlocked') });
                return;
            }
            get().cancelConnect(id);
            const controller = new AbortController();
            pending.set(id, controller);
            const service = AUDIOSCROBBLERS[id];
            patch(id, { phase: 'opening', error: null });
            try {
                const { token, url } = await service.requestAuth();
                popup.location.href = url;
                patch(id, { phase: 'waiting' });
                await awaitAuthorization(service, token, { signal: controller.signal });
                set({ lastfmPasswordFallback: false });
                patch(id, { phase: 'idle' });
            } catch (error) {
                if (controller.signal.aborted) return;
                patch(id, { phase: 'idle', error: errorMessage(error) });
                if (id === 'lastfm') set({ lastfmPasswordFallback: true });
            } finally {
                if (!popup.closed) popup.close();
                if (pending.get(id) === controller) pending.delete(id);
            }
            refresh();
        },

        cancelConnect: (id) => {
            pending.get(id)?.abort();
            pending.delete(id);
            patch(id, { phase: 'idle' });
        },

        loginLastfm: async (username, password) => {
            patch('lastfm', { phase: 'waiting', error: null });
            try {
                await lastfm.loginWithPassword(username, password);
                set({ lastfmPasswordFallback: false });
                patch('lastfm', { phase: 'idle' });
            } catch (error) {
                patch('lastfm', { phase: 'idle', error: errorMessage(error) });
            }
        },

        disconnect: (id) => {
            if (id === 'listenbrainz') setSetting(SETTINGS.listenbrainz, false);
            else if (id === 'maloja') setSetting(SETTINGS.maloja, false);
            else {
                get().cancelConnect(id);
                AUDIOSCROBBLERS[id].disconnect();
            }
        },

        setLastfmCustomCredentials: (credentials) => {
            setSetting(SETTINGS.lastfmCustomApiKey, credentials?.apiKey.trim() ?? '');
            setSetting(SETTINGS.lastfmCustomApiSecret, credentials?.apiSecret.trim() ?? '');
            if (!credentials) setSetting(SETTINGS.lastfmCustomCredentials, false);
            lastfm.disconnect();
        },

        setLastfmUseCustomCredentials: (enabled) => {
            setSetting(SETTINGS.lastfmCustomCredentials, enabled);
            if (!enabled) lastfm.disconnect();
        },

        reportError: (id, error) => patch(id, { error: errorMessage(error) }),

        clearError: (id) => patch(id, { error: null }),
    };
});
