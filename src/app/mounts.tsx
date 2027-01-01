import { lazy, Suspense, useEffect, useState } from 'react';
import { attachDesktopLog, attachDesktopTray, attachDiscordPresence } from '@/engine/desktop';
import { registerChallengeSolver } from '@/engine/api/session';
import { attachListeningTracker } from '@/engine/listening/tracker';
import { initOffline } from '@/engine/offline/library';
import { createPlaybackController, createPlaybackEvents } from '@/engine/playback/adapters';
import { getPlayer } from '@/engine/playback/player';
import { installShortcuts } from '@/engine/playback/shortcuts';
import { solveTurnstile } from '@/engine/playback/turnstile';
import { SCROBBLERS } from '@/engine/scrobble/services';
import { attachScrobbler } from '@/engine/scrobble/session';
import { AccountMenu } from '@/features/account/AccountMenu';
import { EmailAuthMount } from '@/features/account/EmailAuthMount';
import { usePalette } from '@/features/command-palette/paletteStore';
import { ConnectMount } from '@/features/connect';
import { SupportBanner } from '@/features/donate/SupportBanner';
import { DownloadsIndicator } from '@/features/downloads/DownloadsIndicator';
import { OutageNotice } from '@/features/outage/OutageNotice';
import { usePendingInvite } from '@/features/join/pending';
import { LyricsPanel } from '@/features/lyrics/LyricsPanel';
import { useLyricsPrefetch } from '@/features/lyrics/prefetch';
import { attachOfflinePlaylistSync } from '@/features/offline/sync';
import { useOfflineNotice } from '@/features/offline/useOfflineNotice';
import { NowPlaying } from '@/features/player/NowPlaying';
import { useNowPlaying } from '@/features/player/nowPlayingStore';
import { PlayerBar } from '@/features/player/PlayerBar';
import { useEditProfile } from '@/features/profile/editProfileStore';
import { QueuePanel } from '@/features/queue/QueuePanel';
import { SharedModals, useAccentSync } from '@/features/shared';
import { useThemeSync } from '@/features/theme/theme';
import { useFontSync } from '@/features/theme/useFontSync';
import { toggleVisualizerCycle, visualizerNext, visualizerPrev } from '@/features/visualizer/controls';
import { hapticLight } from '@/lib/haptics';
import { useAuth } from '@/stores/auth';
import { useLibrary } from '@/stores/library';
import { blocksLocalPlayback, connectPartyPlayback } from '@/stores/party';
import { connectPlayerStore, usePlayer } from '@/stores/player';
import { connectQueueStore } from '@/stores/queue';
import { useScrobble } from '@/stores/scrobble';
import { useLayout } from './layoutStore';
import { HeaderAccountSlot, PlayerBarSlot, SidePanelSlot } from './slots';
import { useAppearanceSync } from './useAppearanceSync';
import { useNavigationLayers } from './useNavigationLayers';

const VOLUME_STEP = 0.1;

const CommandPalette = lazy(() =>
    import('@/features/command-palette/CommandPalette').then((module) => ({ default: module.CommandPalette }))
);

function CommandPaletteMount() {
    const open = usePalette((state) => state.open);
    const [requested, setRequested] = useState(open);
    if (open && !requested) setRequested(true);
    if (!requested) return null;
    return (
        <Suspense>
            <CommandPalette />
        </Suspense>
    );
}

const EditProfileModal = lazy(() =>
    import('@/features/profile/EditProfileModal').then((module) => ({ default: module.EditProfileModal }))
);

function EditProfileMount() {
    const open = useEditProfile((state) => !!state.profile);
    if (!open) return null;
    return (
        <Suspense>
            <EditProfileModal />
        </Suspense>
    );
}

const toggleLyrics = () => {
    const nowPlaying = useNowPlaying.getState();
    if (nowPlaying.open) nowPlaying.toggleLyrics();
    else useLayout.getState().toggleSidePanel('lyrics');
};

const focusSearch = () => document.querySelector<HTMLInputElement>('header input[name="q"]')?.focus();

const blurActive = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

const shortcutActions = () => {
    const state = usePlayer.getState();
    return {
        playPause: () => void state.togglePlay(),
        seekForward: () => state.seekBy(10),
        seekBackward: () => state.seekBy(-10),
        nextTrack: () => void state.next(),
        previousTrack: () => state.prev(),
        volumeUp: () => state.setVolume(state.volume + VOLUME_STEP),
        volumeDown: () => state.setVolume(state.volume - VOLUME_STEP),
        mute: () => state.toggleMute(),
        shuffle: () => state.toggleShuffle(),
        repeat: () => state.cycleRepeat(),
        queue: () => useLayout.getState().toggleSidePanel('queue'),
        lyrics: toggleLyrics,
        search: focusSearch,
        escape: blurActive,
        visualizerNext,
        visualizerPrev,
        visualizerCycle: toggleVisualizerCycle,
    };
};

const usePlaybackEngine = () => {
    useEffect(() => {
        const player = getPlayer();
        registerChallengeSolver(solveTurnstile);
        player.setPlayGate(() => !blocksLocalPlayback());
        connectPartyPlayback({ controller: createPlaybackController(player), events: createPlaybackEvents(player) });
        const offs = [
            connectPlayerStore(),
            connectQueueStore(),
            attachScrobbler(createPlaybackEvents(player), {
                scrobblers: SCROBBLERS,
                onError: (id, error) => useScrobble.getState().reportError(id, error),
            }),
            attachListeningTracker(createPlaybackEvents(player)),
            attachDiscordPresence(player),
            attachDesktopTray(),
            attachDesktopLog(player),
            attachOfflinePlaylistSync(),
            installShortcuts(shortcutActions),
        ];
        void useAuth.getState().refresh();
        void useLibrary.getState().load();
        void initOffline();
        return () => {
            registerChallengeSolver(null);
            offs.forEach((off) => off());
        };
    }, []);
};

const usePaletteShortcut = () => {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey) return;
            event.preventDefault();
            usePalette.getState().toggle();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, []);
};

const useClickHaptics = () => {
    useEffect(() => {
        document.addEventListener('click', hapticLight, { capture: true });
        return () => document.removeEventListener('click', hapticLight, { capture: true });
    }, []);
};

export function GlobalMounts() {
    usePlaybackEngine();
    useClickHaptics();
    useThemeSync();
    useFontSync();
    useAccentSync();
    useLyricsPrefetch();
    usePaletteShortcut();
    useOfflineNotice();
    useAppearanceSync();
    useNavigationLayers();
    usePendingInvite();
    return (
        <>
            <PlayerBarSlot>
                <PlayerBar />
            </PlayerBarSlot>
            <SidePanelSlot view="queue">
                <QueuePanel />
            </SidePanelSlot>
            <SidePanelSlot view="lyrics">
                <LyricsPanel />
            </SidePanelSlot>
            <HeaderAccountSlot>
                <DownloadsIndicator />
                <AccountMenu />
            </HeaderAccountSlot>
            <NowPlaying />
            <CommandPaletteMount />
            <SharedModals />
            <EditProfileMount />
            <EmailAuthMount />
            <ConnectMount />
            <SupportBanner />
            <OutageNotice />
        </>
    );
}
