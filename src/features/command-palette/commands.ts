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
import { VISUALIZER_PRESETS, visualizerPresetLabel } from '@/engine/visualizers';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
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

const QUALITY_LABELS: Record<Quality, MessageKey> = {
    LOSSLESS: 'shell.palette.quality.lossless',
    HIGH: 'shell.palette.quality.high',
    LOW: 'shell.palette.quality.low',
};

const NAVIGATION: readonly [MessageKey, string, LucideIcon, MessageKey?][] = [
    ['shell.palette.nav.home', '/', Home],
    ['shell.palette.nav.library', '/library', Library, 'shell.palette.nav.libraryKeywords'],
    ['shell.palette.nav.recent', '/recent', Clock, 'shell.palette.nav.recentKeywords'],
    ['shell.palette.nav.unreleased', '/unreleased', Disc3],
    ['shell.palette.nav.parties', '/parties', PartyPopper, 'shell.palette.nav.partiesKeywords'],
    ['shell.palette.nav.settings', '/settings', Settings, 'shell.palette.nav.settingsKeywords'],
    ['shell.palette.nav.about', '/about', Info],
    ['shell.palette.nav.donate', '/donate', HandHeart, 'shell.palette.nav.donateKeywords'],
    ['shell.palette.nav.download', '/download', Download, 'shell.palette.nav.downloadKeywords'],
    ['shell.palette.nav.account', '/account', User, 'shell.palette.nav.accountKeywords'],
];

type PlayerState = ReturnType<typeof usePlayer.getState>;

const navigationCommands = (navigate: (path: string) => void): Command[] =>
    NAVIGATION.map(([label, path, component, keywords]) => ({
        id: `nav:${path}`,
        label: i18n.t('shell.palette.nav.goTo', { page: i18n.t(label) }),
        group: i18n.t('shell.palette.groups.navigation'),
        keywords: keywords && i18n.t(keywords),
        icon: icon(component),
        run: () => navigate(path),
    }));

const trackCommands = (player: PlayerState, track: Track): Command[] => [
    {
        id: 'play:toggle',
        label: player.status === 'playing' ? i18n.t('common.actions.pause') : i18n.t('common.actions.play'),
        group: i18n.t('shell.palette.groups.playback'),
        icon: icon(Pause),
        hint: 'Space',
        run: () => void player.togglePlay(),
    },
    {
        id: 'play:next',
        label: i18n.t('shell.palette.commands.nextTrack'),
        group: i18n.t('shell.palette.groups.playback'),
        icon: icon(SkipForward),
        run: () => void player.next(),
    },
    {
        id: 'play:prev',
        label: i18n.t('shell.palette.commands.previousTrack'),
        group: i18n.t('shell.palette.groups.playback'),
        icon: icon(SkipBack),
        run: () => player.prev(),
    },
    {
        id: 'play:like',
        label: i18n.t('shell.palette.commands.likeTrack'),
        group: i18n.t('shell.palette.groups.nowPlaying'),
        keywords: i18n.t('shell.palette.keywords.likeTrack'),
        icon: icon(Heart),
        run: () => void toggleLike('track', track),
    },
    {
        id: 'play:radio',
        label: player.radio ? i18n.t('shell.palette.commands.stopRadio') : i18n.t('shell.palette.commands.startRadio'),
        group: i18n.t('shell.palette.groups.nowPlaying'),
        keywords: i18n.t('shell.palette.keywords.radio'),
        icon: icon(Radio),
        run: () => (player.radio ? player.disableRadio() : void player.enableRadio([track])),
    },
    {
        id: 'view:fullscreen',
        label: i18n.t('shell.palette.commands.openNowPlaying'),
        group: i18n.t('shell.palette.groups.view'),
        keywords: i18n.t('shell.palette.keywords.nowPlaying'),
        icon: icon(Maximize2),
        run: () => useNowPlaying.getState().setOpen(true),
    },
];

const playbackCommands = (player: PlayerState): Command[] => [
    {
        id: 'play:shuffle',
        label: i18n.t('shell.palette.commands.shuffle'),
        group: i18n.t('shell.palette.groups.playback'),
        icon: icon(Shuffle),
        hint: 'S',
        run: player.toggleShuffle,
    },
    {
        id: 'play:repeat',
        label: i18n.t('shell.palette.commands.repeat'),
        group: i18n.t('shell.palette.groups.playback'),
        icon: icon(Repeat),
        hint: 'R',
        run: player.cycleRepeat,
    },
    {
        id: 'play:mute',
        label: player.muted ? i18n.t('shell.palette.commands.unmute') : i18n.t('shell.palette.commands.mute'),
        group: i18n.t('shell.palette.groups.playback'),
        icon: icon(Volume2),
        hint: 'M',
        run: player.toggleMute,
    },
    {
        id: 'play:volume-up',
        label: i18n.t('shell.palette.commands.volumeUp'),
        group: i18n.t('shell.palette.groups.playback'),
        keywords: i18n.t('shell.palette.keywords.volumeUp'),
        icon: icon(Volume2),
        hint: '↑',
        run: () => player.setVolume(player.volume + VOLUME_STEP),
    },
    {
        id: 'play:volume-down',
        label: i18n.t('shell.palette.commands.volumeDown'),
        group: i18n.t('shell.palette.groups.playback'),
        keywords: i18n.t('shell.palette.keywords.volumeDown'),
        icon: icon(Volume1),
        hint: '↓',
        run: () => player.setVolume(player.volume - VOLUME_STEP),
    },
];

const queueViewCommands = (): Command[] => [
    {
        id: 'queue:open',
        label: i18n.t('shell.palette.commands.showQueue'),
        group: i18n.t('shell.palette.groups.queue'),
        icon: icon(ListMusic),
        hint: 'Q',
        run: () => useLayout.getState().openSidePanel('queue'),
    },
    {
        id: 'queue:clear',
        label: i18n.t('shell.palette.commands.clearQueue'),
        group: i18n.t('shell.palette.groups.queue'),
        icon: icon(Trash2),
        run: () => useQueue.getState().clearQueue(),
    },
];

const viewCommands = (): Command[] => [
    {
        id: 'view:lyrics',
        label: i18n.t('shell.palette.commands.showLyrics'),
        group: i18n.t('shell.palette.groups.view'),
        icon: icon(MicVocal),
        hint: 'L',
        run: () => useLayout.getState().openSidePanel('lyrics'),
    },
    {
        id: 'view:visualizer',
        label: getSettingValue('visualizer')
            ? i18n.t('shell.palette.commands.visualizerOff')
            : i18n.t('shell.palette.commands.visualizerOn'),
        group: i18n.t('shell.palette.groups.view'),
        icon: icon(AudioWaveform),
        run: () => void setVisualizerEnabled(!getSettingValue('visualizer')),
    },
    ...VISUALIZER_PRESETS.map((preset) => ({
        id: `view:preset:${preset.key}`,
        label: i18n.t('shell.palette.commands.visualizerPreset', { preset: visualizerPresetLabel(preset) }),
        group: i18n.t('shell.palette.groups.view'),
        keywords: i18n.t('shell.palette.keywords.visualizerPreset'),
        icon: icon(AudioWaveform),
        run: () => selectVisualizerPreset(preset.key),
    })),
];

const audioCommands = (player: PlayerState): Command[] => [
    ...QUALITY_PRIORITY.map((quality) => ({
        id: `audio:quality:${quality}`,
        label: i18n.t('shell.palette.commands.quality', { quality: i18n.t(QUALITY_LABELS[quality]) }),
        group: i18n.t('shell.palette.groups.audio'),
        keywords: i18n.t('shell.palette.keywords.quality'),
        icon: icon(AudioLines),
        run: () => player.setQuality(quality),
    })),
    ...[15, 30, 60, 120].map((minutes) => ({
        id: `audio:sleep:${minutes}`,
        label: i18n.t('shell.palette.commands.sleepTimer', { count: minutes }),
        group: i18n.t('shell.palette.groups.audio'),
        keywords: i18n.t('shell.palette.keywords.sleepTimer'),
        icon: icon(Timer),
        run: () => startSleepTimer(minutes),
    })),
    ...(player.sleepTimer.mode !== 'off'
        ? [
              {
                  id: 'audio:sleep:off',
                  label: i18n.t('shell.palette.commands.sleepTimerOff'),
                  group: i18n.t('shell.palette.groups.audio'),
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
              label: i18n.t('common.actions.signOut'),
              group: i18n.t('shell.palette.groups.account'),
              icon: icon(LogOut),
              run: () => void useAuth.getState().signOut(),
          }
        : {
              id: 'account:signin',
              label: i18n.t('shell.palette.commands.signInDiscord'),
              group: i18n.t('shell.palette.groups.account'),
              icon: icon(LogIn),
              run: () => void useAuth.getState().signIn('discord'),
          };

export const buildCommands = (navigate: (path: string) => void, _language?: string): Command[] => {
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
            label: i18n.t('shell.palette.commands.createPlaylist'),
            group: i18n.t('shell.palette.groups.library'),
            keywords: i18n.t('shell.palette.keywords.createPlaylist'),
            icon: icon(ListPlus),
            run: () => openCreatePlaylist(),
        },
        ...systemCommands(navigate, user),
        signInCommand(user),
    ];
};
