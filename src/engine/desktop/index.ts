import { getTrack } from '@/engine/api/catalog';
import { onlineImageUrl } from '@/engine/api/images';
import { audioGraph } from '@/engine/audio/graph';
import type { Player } from '@/engine/playback/player';
import type { PlayerEvents } from '@/engine/playback/types';
import type { StreamProbe, Track, Unsubscribe } from '@/engine/types';
import { i18n } from '@/i18n';
import { subscribeSetting, type SettingDef } from '@/engine/storage/settings';
import { getTrackArtists, getTrackTitle } from '@/lib/track';
import { DISCORD_SETTINGS, presenceCard, presenceLinks, showsQuality } from './presence';

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

const tauri = (): Invoke | null =>
    (window as { __TAURI_INTERNALS__?: { invoke?: Invoke } }).__TAURI_INTERNALS__?.invoke ?? null;

export const isDesktop = (): boolean => tauri() !== null;

export const openExternal = (url: string): void => {
    void tauri()?.('open_external', { url }).catch(() => undefined);
};

export const desktopFullscreen = async (on?: boolean): Promise<boolean | null> => {
    const result = await tauri()?.('window_fullscreen', { on }).catch(() => null);
    return typeof result === 'boolean' ? result : null;
};

export const desktopMini = async (on: boolean): Promise<boolean> =>
    (await tauri()?.('window_mini', { on }).catch(() => null)) === on;

export const openAuthWindow = (): Window | null => {
    if (!isDesktop()) return window.open('', '_blank');
    const location = {
        set href(url: string) {
            openExternal(url);
        },
    };
    return { location, closed: true, close: () => undefined } as unknown as Window;
};

const EVENTS: (keyof PlayerEvents)[] = ['trackstart', 'play', 'pause', 'seeked', 'ended'];

const MAX_ARTWORK = 256;
const artworkById = new Map<string, string>();

const presenceArtwork = async (track: Track): Promise<string> => {
    const usable = (url: string) => url.startsWith('https://') && url.length <= MAX_ARTWORK;
    const saved = track.album?.cover ? onlineImageUrl(track.album.cover, 640) : '';
    if (usable(saved)) return saved;
    const id = String(track.id);
    const known = artworkById.get(id);
    if (known !== undefined) return known;
    if (!id.startsWith('x:')) return '';
    try {
        const { album } = await getTrack(id, { signal: AbortSignal.timeout(4000) });
        const url = album?.cover ? onlineImageUrl(album.cover, 640) : '';
        artworkById.set(id, usable(url) ? url : '');
        return artworkById.get(id) ?? '';
    } catch {
        return '';
    }
};

export const attachDiscordPresence = (player: Player): Unsubscribe => {
    const invoke = tauri();
    if (!invoke) return () => undefined;
    const { core } = player;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let probe: StreamProbe | null = null;
    const send = async () => {
        const track = core.track;
        const media = core.active;
        if (!track) {
            void invoke('discord_clear').catch(() => undefined);
            return;
        }
        const artwork = await presenceArtwork(track);
        if (core.track !== track) return;
        probe = core.stream?.probe ?? null;
        const duration = Number.isFinite(media.duration) && media.duration > 0 ? media.duration : track.duration || 0;
        void invoke('discord_update_song', {
            song: {
                title: getTrackTitle(track) || i18n.t('engine.unknown.title'),
                artist: getTrackArtists(track) || i18n.t('engine.unknown.artist'),
                album: track.album?.title ?? null,
                artwork,
                url: presenceLinks(track).track,
                position: media.currentTime || 0,
                duration,
                playing: !media.paused,
                card: presenceCard(track, probe),
            },
        }).catch(() => undefined);
    };
    const queue = () => {
        clearTimeout(timer);
        timer = setTimeout(() => void send(), 250);
    };
    const offs = [
        ...EVENTS.map((event) => core.events.on(event, queue)),
        core.events.on('change', () => {
            if (showsQuality() && (core.stream?.probe ?? null) !== probe) queue();
        }),
        ...DISCORD_SETTINGS.map((setting) => subscribeSetting(setting as SettingDef<unknown>, queue)),
    ];
    return () => {
        clearTimeout(timer);
        offs.forEach((off) => off());
        void invoke('discord_clear').catch(() => undefined);
    };
};

export const attachDesktopLog = ({ core }: Player): Unsubscribe => {
    const invoke = tauri();
    if (!invoke) return () => undefined;
    const write = (message: string) => {
        const { active, track } = core;
        const { context } = audioGraph;
        const state = [
            `track=${track?.id.startsWith('local-') ? 'local' : (track?.id ?? 'none')}`,
            `at=${(active.currentTime || 0).toFixed(1)}`,
            `paused=${active.paused}`,
            `ready=${active.readyState}`,
            `net=${active.networkState}`,
            `rate=${active.playbackRate}`,
            `vol=${active.volume.toFixed(2)}${active.muted ? ' muted' : ''}`,
            `ctx=${context ? `${context.state}@${context.currentTime.toFixed(1)}` : 'none'}`,
        ];
        void invoke('log_write', { line: `${message} | ${state.join(' ')}` }).catch(() => undefined);
    };
    const offs = [
        ...(['trackstart', 'play', 'pause', 'seeked', 'ended'] as const).map((event) =>
            core.events.on(event, () => write(event))
        ),
        core.events.on('unavailable', () => write('unavailable')),
        core.events.on('log', write),
    ];
    return () => offs.forEach((off) => off());
};

export const attachDesktopTray = (): Unsubscribe => {
    const invoke = tauri();
    if (!invoke) return () => undefined;
    const send = () =>
        void invoke('tray_labels', {
            disable: i18n.t('engine.desktop.tray.disableDiscord'),
            enable: i18n.t('engine.desktop.tray.enableDiscord'),
            quit: i18n.t('engine.desktop.tray.quit'),
            log: i18n.t('engine.desktop.tray.log'),
        }).catch(() => undefined);
    send();
    i18n.on('languageChanged', send);
    return () => i18n.off('languageChanged', send);
};

export const setDesktopDiscord = (enabled: boolean): void => {
    void tauri()?.('discord_set_enabled', { enabled }).catch(() => undefined);
};

export const isDesktopDiscordEnabled = async (): Promise<boolean> =>
    (await tauri()?.('discord_enabled').catch(() => true)) !== false;

export const setDesktopAutoUpdate = (enabled: boolean): void => {
    void tauri()?.('update_set_auto', { enabled }).catch(() => undefined);
};

export const setDesktopBusy = (busy: boolean): void => {
    void tauri()?.('update_set_busy', { busy }).catch(() => undefined);
};

export const checkDesktopUpdate = async (): Promise<string | null> => {
    const invoke = tauri();
    if (!invoke) return null;
    return ((await invoke('update_check')) as string | null) ?? null;
};

export const installDesktopUpdate = async (): Promise<void> => {
    await tauri()?.('update_install');
};
