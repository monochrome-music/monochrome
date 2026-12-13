import type { ReactNode } from 'react';
import {
    AudioLines,
    AudioWaveform,
    Clock,
    Disc3,
    Download,
    HandHeart,
    Heart,
    Home,
    Info,
    Library,
    ListMusic,
    ListPlus,
    LogIn,
    LogOut,
    Maximize2,
    MicVocal,
    Moon,
    Pause,
    PartyPopper,
    Radio,
    Repeat,
    Settings,
    Shuffle,
    SkipBack,
    SkipForward,
    Timer,
    Trash2,
    User,
    Volume1,
    Volume2,
    type LucideIcon,
} from 'lucide-react';
import { useLayout } from '@/app/layoutStore';
import { VISUALIZER_PRESETS } from '@/engine/visualizers';
import { QUALITY_PRIORITY, type Quality } from '@/lib/quality';
import { useNowPlaying } from '@/features/player/nowPlayingStore';
import { startSleepTimer, stopSleepTimer } from '@/features/player/sleep';
import { openCreatePlaylist, toggleLike } from '@/features/shared';
import { selectVisualizerPreset, setVisualizerEnabled } from '@/features/visualizer/controls';
import type { AuthUser, Track } from '@/engine/types';
import { useAuth } from '@/stores/auth';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { getSettingValue } from '@/stores/settings';
import { icon } from './icon';
import { queueCommands } from './queueCommands';
import { systemCommands } from './systemCommands';

export interface Command {
    id: string;
    label: string;
    group: string;
    keywords?: string;
    icon: ReactNode;
    hint?: string;
    keepOpen?: boolean;
    run: () => void;
}

const VOLUME_STEP = 0.1;

const QUALITY_LABELS: Record<Quality, string> = {
    LOSSLESS: 'Lossless (FLAC)',
    HIGH: 'High (AAC 320)',
    LOW: 'Low (AAC 96)',
};

const NAVIGATION: readonly [string, string, LucideIcon, string?][] = [
    ['Home', '/', Home],
    ['Library', '/library', Library, 'favorites playlists liked'],
    ['Recently played', '/recent', Clock, 'history'],
    ['Unreleased', '/unreleased', Disc3],
    ['Listening parties', '/parties', PartyPopper, 'party together'],
    ['Settings', '/settings', Settings, 'preferences options'],
    ['About', '/about', Info],
    ['Donate', '/donate', HandHeart, 'support donation'],
    ['Get the App', '/download', Download, 'install desktop mobile android ios'],
    ['Account', '/account', User, 'profile'],
];

type PlayerState = ReturnType<typeof usePlayer.getState>;

const navigationCommands = (navigate: (path: string) => void): Command[] =>
    NAVIGATION.map(([label, path, component, keywords]) => ({
        id: `nav:${path}`,
        label: `Go to ${label}`,
        group: 'Navigation',
        keywords,
        icon: icon(component),
        run: () => navigate(path),
    }));

const trackCommands = (player: PlayerState, track: Track): Command[] => [
    {
        id: 'play:toggle',
        label: player.status === 'playing' ? 'Pause' : 'Play',
        group: 'Playback',
        icon: icon(Pause),
        hint: 'Space',
        run: () => void player.togglePlay(),
    },
    {
        id: 'play:next',
        label: 'Next track',
        group: 'Playback',
        icon: icon(SkipForward),
        run: () => void player.next(),
    },
    {
        id: 'play:prev',
        label: 'Previous track',
        group: 'Playback',
        icon: icon(SkipBack),
        run: () => player.prev(),
    },
    {
        id: 'play:like',
        label: 'Like current track',
        group: 'Now playing',
        keywords: 'favorite unlike heart',
        icon: icon(Heart),
        run: () => void toggleLike('track', track),
    },
    {
        id: 'play:radio',
        label: player.radio ? 'Stop Infinite Radio' : 'Start Infinite Radio',
        group: 'Now playing',
        keywords: 'autoplay similar',
        icon: icon(Radio),
        run: () => (player.radio ? player.disableRadio() : void player.enableRadio([track])),
    },
    {
        id: 'view:fullscreen',
        label: 'Open Now Playing',
        group: 'View',
        keywords: 'fullscreen cover',
        icon: icon(Maximize2),
        run: () => useNowPlaying.getState().setOpen(true),
    },
];

const playbackCommands = (player: PlayerState): Command[] => [
    {
        id: 'play:shuffle',
        label: 'Toggle shuffle',
        group: 'Playback',
        icon: icon(Shuffle),
        hint: 'S',
        run: player.toggleShuffle,
    },
    {
        id: 'play:repeat',
        label: 'Cycle repeat',
        group: 'Playback',
        icon: icon(Repeat),
        hint: 'R',
        run: player.cycleRepeat,
    },
    {
        id: 'play:mute',
        label: player.muted ? 'Unmute' : 'Mute',
        group: 'Playback',
        icon: icon(Volume2),
        hint: 'M',
        run: player.toggleMute,
    },
    {
        id: 'play:volume-up',
        label: 'Volume up',
        group: 'Playback',
        keywords: 'louder',
        icon: icon(Volume2),
        hint: '↑',
        run: () => player.setVolume(player.volume + VOLUME_STEP),
    },
    {
        id: 'play:volume-down',
        label: 'Volume down',
        group: 'Playback',
        keywords: 'quieter softer',
        icon: icon(Volume1),
        hint: '↓',
        run: () => player.setVolume(player.volume - VOLUME_STEP),
    },
];

const queueViewCommands = (): Command[] => [
    {
        id: 'queue:open',
        label: 'Show queue',
        group: 'Queue',
        icon: icon(ListMusic),
        hint: 'Q',
        run: () => useLayout.getState().openSidePanel('queue'),
    },
    {
        id: 'queue:clear',
        label: 'Clear queue',
        group: 'Queue',
        icon: icon(Trash2),
        run: () => useQueue.getState().clearQueue(),
    },
];

const viewCommands = (): Command[] => [
    {
        id: 'view:lyrics',
        label: 'Show lyrics',
        group: 'View',
        icon: icon(MicVocal),
        hint: 'L',
        run: () => useLayout.getState().openSidePanel('lyrics'),
    },
    {
        id: 'view:visualizer',
        label: getSettingValue('visualizer') ? 'Turn off visualizer' : 'Turn on visualizer',
        group: 'View',
        icon: icon(AudioWaveform),
        run: () => void setVisualizerEnabled(!getSettingValue('visualizer')),
    },
    ...VISUALIZER_PRESETS.map((preset) => ({
        id: `view:preset:${preset.key}`,
        label: `Visualizer: ${preset.label}`,
        group: 'View',
        keywords: 'preset visualizer',
        icon: icon(AudioWaveform),
        run: () => selectVisualizerPreset(preset.key),
    })),
];

const audioCommands = (player: PlayerState): Command[] => [
    ...QUALITY_PRIORITY.map((quality) => ({
        id: `audio:quality:${quality}`,
        label: `Streaming quality: ${QUALITY_LABELS[quality]}`,
        group: 'Audio',
        keywords: 'quality bitrate flac',
        icon: icon(AudioLines),
        run: () => player.setQuality(quality),
    })),
    ...[15, 30, 60, 120].map((minutes) => ({
        id: `audio:sleep:${minutes}`,
        label: `Sleep timer: ${minutes} minutes`,
        group: 'Audio',
        keywords: 'sleep timer stop',
        icon: icon(Timer),
        run: () => startSleepTimer(minutes),
    })),
    ...(player.sleepTimer.mode !== 'off'
        ? [
              {
                  id: 'audio:sleep:off',
                  label: 'Turn off sleep timer',
                  group: 'Audio',
                  icon: icon(Moon),
                  run: stopSleepTimer,
              },
          ]
        : []),
];

const signInCommand = (user: AuthUser | null): Command =>
    user
        ? {
              id: 'account:signout',
              label: 'Sign out',
              group: 'Account',
              icon: icon(LogOut),
              run: () => void useAuth.getState().signOut(),
          }
        : {
              id: 'account:signin',
              label: 'Sign in with Discord',
              group: 'Account',
              icon: icon(LogIn),
              run: () => void useAuth.getState().signIn('discord'),
          };

export const buildCommands = (navigate: (path: string) => void): Command[] => {
    const player = usePlayer.getState();
    const { track } = player;
    const user = useAuth.getState().user;
    return [
        ...navigationCommands(navigate),
        ...(track ? trackCommands(player, track) : []),
        ...playbackCommands(player),
        ...queueViewCommands(),
        ...queueCommands(track),
        ...viewCommands(),
        ...audioCommands(player),
        {
            id: 'library:create',
            label: 'Create playlist',
            group: 'Library',
            keywords: 'new playlist',
            icon: icon(ListPlus),
            run: () => openCreatePlaylist(),
        },
        ...systemCommands(navigate, user),
        signInCommand(user),
    ];
};
