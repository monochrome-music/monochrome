import { QUALITY_PRIORITY, type Quality } from '@/lib/quality';
import { AUTOMIX_STYLES, type AutomixStyle } from '@/engine/automix/core';
import { bool, json, num, obfuscated, oneOf, str } from './codecs';
import { LANGUAGE_CODES } from '@/i18n/languages';
import { defineSetting, type SettingDef } from './settings';
import { DEFAULT_SHORTCUTS, type Shortcut, type ShortcutAction } from './shortcuts-schema';
import type { StoredTrack } from './stored';
import type { ThemeSpec } from '@/engine/theme/model';

const flag = (key: string, fallback: boolean | (() => boolean), legacyKey?: string) =>
    defineSetting({ key, codec: bool, fallback, legacyKey });

const text = (key: string, fallback: string) => defineSetting({ key, codec: str, fallback });

const secret = (key: string) => defineSetting({ key, codec: obfuscated, fallback: '' });

const clamp = (min: number, max: number) => (value: number) => Math.max(min, Math.min(max, value));

const number = (key: string, fallback: number, min = -Infinity, max = Infinity) =>
    defineSetting({ key, codec: num, fallback, normalize: clamp(min, max) });

const LEGACY_SILENCE_CROSSFADE = 'smart-silence-skip-enabled';

export const VISUALIZER_PRESET_KEYS = ['lcd', 'particles', 'unknown-pleasures', 'butterchurn', 'kawarp'] as const;

export const THEMES = [
    'system',
    'monochrome',
    'white',
    'dark',
    'ocean',
    'purple',
    'forest',
    'mocha',
    'machiatto',
    'frappe',
    'latte',
    'custom',
] as const;
export type Theme = (typeof THEMES)[number];

export interface CustomTheme {
    background: string;
    foreground: string;
    secondary: string;
    border: string;
    highlight: string;
}

export const DEFAULT_CUSTOM_THEME: CustomTheme = {
    background: '#000000',
    foreground: '#fafafa',
    secondary: '#27272a',
    border: '#27272a',
    highlight: '#ffffff',
};

const SOURCE_LOCKS = ['newapi', 'fallback', 'fallback2', 'index'] as const;
type SourceLock = (typeof SOURCE_LOCKS)[number] | '';

export const SIDEBAR_ITEMS = [
    'sidebar-nav-home',
    'sidebar-nav-library',
    'sidebar-nav-recent',
    'sidebar-nav-unreleased',
    'sidebar-nav-donate',
    'sidebar-nav-settings',
    'sidebar-nav-about-bottom',
    'sidebar-nav-discordbtn',
    'sidebar-nav-party',
    'sidebar-nav-githubbtn',
] as const;

export const DISCORD_FIELDS = [
    'title',
    'artist',
    'album',
    'quality',
    'format',
    'bitDepth',
    'sampleRate',
    'off',
] as const;
export type DiscordField = (typeof DISCORD_FIELDS)[number];

const DISCORD_BUTTONS = ['listen', 'album', 'artist', 'off'] as const;
export type DiscordButton = (typeof DISCORD_BUTTONS)[number];

const discordLine = (key: string, fallback: DiscordField) =>
    defineSetting<DiscordField>({ key, codec: oneOf(DISCORD_FIELDS), fallback });

const discordButton = (key: string, fallback: DiscordButton) =>
    defineSetting<DiscordButton>({ key, codec: oneOf(DISCORD_BUTTONS), fallback });

interface StoredQueue {
    queue?: StoredTrack[];
    shuffleOrder?: number[];
    // Legacy snapshots stored the complete tracks for both orders.
    shuffledQueue?: StoredTrack[];
    originalQueueBeforeShuffle?: StoredTrack[];
    currentQueueIndex?: number;
    shuffleActive?: boolean;
    repeatMode?: number;
}

interface StoredPosition {
    id: string;
    time: number;
}

export interface BinauralConfig {
    enabled: boolean;
    crossfeedEnabled: boolean;
    crossfeedLevel: string;
    hrtfPreset: string;
    wideningEnabled: boolean;
    wideningAmount: number;
}

export type FontConfig =
    | { type: 'preset' | 'google'; family: string }
    | { type: 'url'; family: string; url: string }
    | { type: 'uploaded'; family: string; fontId: string };

export interface UploadedFont {
    name: string;
    base64: string;
    format: string;
    size: number;
    uploadedAt: number;
}

export const DEV_MODE_DEFAULT_URL = 'http://127.0.0.1:8000';

const mergeDefaults =
    <T extends object>(defaults: T) =>
    (value: T): T => ({ ...defaults, ...(value && typeof value === 'object' ? value : {}) });

const sidebarOrder = (value: string[]): string[] => {
    const known = new Set<string>(SIDEBAR_ITEMS);
    const ordered = [...new Set(Array.isArray(value) ? value.filter((id) => known.has(id)) : [])];
    return [...ordered, ...SIDEBAR_ITEMS.filter((id) => !ordered.includes(id))];
};

const migrateDownloadQuality = (value: string): string =>
    value === 'MP3_320' ? 'FFMPEG_MP3_320' : /^(HI_RES|DOLBY_ATMOS)/.test(value) ? 'LOSSLESS' : value;

const BINAURAL_DEFAULTS: BinauralConfig = {
    enabled: false,
    crossfeedEnabled: true,
    crossfeedLevel: 'medium',
    hrtfPreset: 'studio',
    wideningEnabled: true,
    wideningAmount: 1,
};

const FONT_DEFAULTS: FontConfig = { type: 'preset', family: 'Inter' };

// Only these preferences may cross devices through settings backup files.
export const PORTABLE_SETTINGS = {
    language: defineSetting<string>({
        key: 'monochrome-language',
        codec: oneOf(['auto', ...LANGUAGE_CODES]),
        fallback: 'auto',
    }),
    volume: number('volume', 0.7, 0, 1),
    muted: flag('muted', false),
    playbackQuality: defineSetting<Quality>({
        key: 'playback-quality',
        codec: oneOf(QUALITY_PRIORITY),
        fallback: 'LOSSLESS',
    }),
    gaplessPlayback: flag('gapless-playback-enabled', true),
    albumBackground: flag('album-background-enabled', true),
    dynamicColor: flag('dynamic-color-enabled', true),
    theme: defineSetting<Theme>({ key: 'monochrome-theme', codec: oneOf(THEMES), fallback: 'system' }),
    customTheme: defineSetting<CustomTheme>({
        key: 'monochrome-custom-theme',
        codec: json<CustomTheme>(),
        fallback: DEFAULT_CUSTOM_THEME,
    }),
    themeSpec: defineSetting<ThemeSpec | null>({
        key: 'monochrome-theme-spec',
        codec: json<ThemeSpec | null>(),
        fallback: null,
    }),
    savedThemes: defineSetting<ThemeSpec[]>({
        key: 'monochrome-saved-themes',
        codec: json<ThemeSpec[]>(),
        fallback: [],
    }),
    fullscreenCoverNoRound: flag('fullscreen-cover-no-round', true),
    fullscreenCoverTilt: flag('fullscreen-cover-vanilla-tilt', true),
    fullscreenCoverTiltDistance: number('fullscreen-cover-tilt-distance', 10),
    fullscreenCoverTiltSpeed: number('fullscreen-cover-tilt-speed', 240),
    fullscreenCoverClickAction: text('fullscreen-cover-click-action', 'exit'),
    compactArtistCards: flag('card-compact-artist', true),
    compactAlbumCards: flag('card-compact-album', false),
    artistBanners: flag('artist-banners-enabled', true),
    disableBlur: flag('disable-blur-effects', false),
    showQualityBadges: flag('show-quality-badges', true),
    useAlbumReleaseYear: flag('use-album-release-year', true),
    donationPrompts: flag('donation-prompts-enabled', true),
    serverDisruptionDismissed: flag('server-disruption-dismissed', false),
    nowPlayingMode: text('now-playing-mode', 'cover'),
    waveformSeekbar: flag('waveform-seekbar-enabled', false),
    sidebarCollapsed: flag('monochrome-sidebar-collapsed', false),
    sidebarShowHome: flag('sidebar-show-home', true),
    sidebarShowLibrary: flag('sidebar-show-library', true),
    sidebarShowRecent: flag('sidebar-show-recent', true),
    sidebarShowUnreleased: flag('sidebar-show-unreleased', true),
    sidebarShowDonate: flag('sidebar-show-donate', true),
    sidebarShowAbout: flag('sidebar-show-about', true),
    sidebarShowDiscord: flag('sidebar-show-discord', true),
    sidebarShowGithub: flag('sidebar-show-github', true),
    sidebarShowParty: flag('sidebar-show-party', true),
    sidebarOrder: defineSetting<string[]>({
        key: 'sidebar-menu-order',
        codec: json<string[]>(),
        fallback: () => [...SIDEBAR_ITEMS],
        normalize: sidebarOrder,
    }),
    closeModalsOnNavigation: flag('close-modals-on-navigation', false),
    interceptBackToCloseModals: flag('intercept-back-to-close-modals', false),
    settingsActiveTab: text('settings-active-tab', 'appearance'),
    fontConfig: defineSetting<FontConfig>({
        key: 'monochrome-font-config-v2',
        codec: json<FontConfig>(),
        fallback: () => ({ ...FONT_DEFAULTS }),
        normalize: mergeDefaults<FontConfig>(FONT_DEFAULTS),
    }),
    fontSize: number('monochrome-font-size', 100, 50, 200),
    customFonts: defineSetting<Record<string, UploadedFont>>({
        key: 'monochrome-custom-fonts',
        codec: json<Record<string, UploadedFont>>(),
        fallback: () => ({}),
    }),
    keyboardShortcuts: defineSetting<Record<ShortcutAction, Shortcut>>({
        key: 'keyboard-shortcuts',
        codec: json<Record<ShortcutAction, Shortcut>>(),
        fallback: () => ({ ...DEFAULT_SHORTCUTS }),
        normalize: mergeDefaults<Record<ShortcutAction, Shortcut>>(DEFAULT_SHORTCUTS),
    }),

    replayGainMode: defineSetting({
        key: 'replay-gain-mode',
        codec: oneOf(['off', 'track', 'album']),
        fallback: 'track',
    }),
    replayGainPreamp: number('replay-gain-preamp', 3, -60, 20),
    silenceRemoval: flag('silence-removal-enabled', true, LEGACY_SILENCE_CROSSFADE),
    crossfade: flag('crossfade-enabled', false, LEGACY_SILENCE_CROSSFADE),
    crossfadeDuration: defineSetting({
        key: 'crossfade-duration-seconds',
        codec: num,
        fallback: 5,
        normalize: (value: number) => clamp(1, 12)(value || 5),
    }),
    automix: flag('automix-enabled', false),
    automixStyle: defineSetting<AutomixStyle>({
        key: 'automix-style',
        codec: oneOf(AUTOMIX_STYLES),
        fallback: 'auto',
    }),
    automixTempoMatch: flag('automix-tempo-match', true),
    monoAudio: flag('mono-audio-enabled', false),
    exclusiveMode: flag('exclusive-mode-enabled', false),
    exponentialVolume: flag('exponential-volume-enabled', false),
    pauseOnMute: flag('pause-on-mute-enabled', false),
    playbackSpeed: defineSetting({
        key: 'audio-effects-speed',
        codec: num,
        fallback: 1,
        normalize: (value: number) => clamp(0.01, 100)(Number.isNaN(value) ? 1 : value),
    }),
    preservePitch: flag('audio-effects-pitch-preserve', true),
    binaural: defineSetting<BinauralConfig>({
        key: 'binaural-dsp',
        codec: json<BinauralConfig>(),
        fallback: () => ({ ...BINAURAL_DEFAULTS }),
        normalize: mergeDefaults(BINAURAL_DEFAULTS),
    }),
    sourceLock: defineSetting<SourceLock>({ key: 'source-lock', codec: oneOf(SOURCE_LOCKS), fallback: '' }),
    radio: flag('radio-enabled', false),
    autoplay: flag('autoplay-enabled', false),
    continuePlayback: flag('continue-playback', true),
    smartRecommendations: flag('smart-recommendations-enabled', true),

    downloadQuality: defineSetting({
        key: 'download-quality',
        codec: str,
        fallback: 'LOSSLESS',
        normalize: migrateDownloadQuality,
    }),
    losslessContainer: text('lossless-container', 'flac'),
    coverArtSize: text('cover-art-size', '1280'),
    lyricsWithDownloads: flag('lyrics-download-with-tracks', false),
    playlistGenerateM3u: flag('playlist-generate-m3u', true),
    playlistGenerateM3u8: flag('playlist-generate-m3u8', false),
    playlistGenerateCue: flag('playlist-generate-cue', false),
    playlistGenerateNfo: flag('playlist-generate-nfo', false),
    playlistGenerateJson: flag('playlist-generate-json', false),
    playlistRelativePaths: flag('playlist-relative-paths', true),
    playlistSeparateDiscs: flag('playlist-separate-discs-in-zip', true),
    playlistIncludeCover: flag('playlist-include-cover', true),

    visualizer: flag('visualizer-enabled', true),
    visualizerSmartIntensity: flag('visualizer-smart-intensity', true),
    visualizerPreset: defineSetting<(typeof VISUALIZER_PRESET_KEYS)[number]>({
        key: 'visualizer-preset',
        codec: oneOf(VISUALIZER_PRESET_KEYS),
        fallback: 'kawarp',
    }),
    visualizerMode: defineSetting({ key: 'visualizer-mode', codec: oneOf(['solid', 'blended']), fallback: 'solid' }),
    visualizerSensitivity: number('visualizer-sensitivity', 1),
    visualizerDimAmount: number('visualizer-dim-amount', 1),
    butterchurnCycle: flag('butterchurn-cycle-enabled', true),
    butterchurnCycleDuration: number('butterchurn-cycle-duration', 30),
    butterchurnRandomize: flag('butterchurn-randomize-enabled', true),
    cdAlbumCover: flag('cd-album-cover-enabled', true),

    homeRecommendedSongs: flag('home-show-recommended-songs', true),
    homeRecommendedAlbums: flag('home-show-recommended-albums', true),
    homeRecommendedArtists: flag('home-show-recommended-artists', true),
    homeJumpBackIn: flag('home-show-jump-back-in', true),
    homeEditorsPicks: flag('home-show-editors-picks', true),
    homeShuffleEditorsPicks: flag('home-shuffle-editors-picks', true),
    homeEditorsPicksSource: text('home-editors-picks-source', 'current'),

    likeAlbumTracks: flag('like-album-tracks', false),
    eqActiveMode: defineSetting({
        key: 'eq-active-mode',
        codec: oneOf(['autoeq', 'parametric', 'legacy', 'speaker']),
        fallback: 'autoeq',
    }),
};

export const SETTINGS = {
    ...PORTABLE_SETTINGS,
    playbackQueue: defineSetting<StoredQueue | null>({
        key: 'monochrome-queue',
        codec: json<StoredQueue | null>(),
        fallback: null,
    }),
    playbackPosition: defineSetting<StoredPosition | null>({
        key: 'monochrome-playback-position',
        codec: json<StoredPosition | null>(),
        fallback: null,
    }),
    mdbMetadata: flag('experimental-mdb-metadata', false),
    devMode: flag('dev-mode-enabled', false),
    devModeUrl: text('dev-mode-url', ''),
    analytics: flag('analytics-enabled', true),
    epilepsyWarningDismissed: flag('epilepsy-warning-dismissed', false),
    pwaAutoUpdate: flag('pwa-auto-update-enabled', true),

    lastfm: flag('lastfm-enabled', false),
    lastfmLoveOnLike: flag('lastfm-love-on-like', false),
    lastfmScrobblePercentage: defineSetting({
        key: 'lastfm-scrobble-percentage',
        codec: num,
        fallback: 75,
        normalize: (value: number) => clamp(1, 100)(Math.round(value) || 75),
    }),
    lastfmCustomCredentials: flag('lastfm-use-custom-credentials', false),
    lastfmCustomApiKey: secret('lastfm-custom-api-key'),
    lastfmCustomApiSecret: secret('lastfm-custom-api-secret'),
    librefm: flag('librefm-enabled', false),
    librefmLoveOnLike: flag('librefm-love-on-like', false),
    listenbrainz: flag('listenbrainz-enabled', false),
    listenbrainzLoveOnLike: flag('listenbrainz-love-on-like', false),
    listenbrainzToken: text('listenbrainz-token', ''),
    listenbrainzCustomUrl: text('listenbrainz-custom-url', ''),
    maloja: flag('maloja-enabled', false),
    malojaToken: text('maloja-token', ''),
    malojaCustomUrl: text('maloja-custom-url', ''),
    sonosphere: flag('sonosphere-enabled', false),
    sonosphereLoveOnLike: flag('sonosphere-love-on-like', false),

    miniplayerLyrics: flag('miniplayer-lyrics', false),

    discordStatusText: defineSetting<'app' | 'title' | 'artist'>({
        key: 'discord-status-text',
        codec: oneOf(['app', 'title', 'artist']),
        fallback: 'app',
    }),
    discordAppName: defineSetting<'app' | 'title' | 'artist' | 'custom'>({
        key: 'discord-app-name',
        codec: oneOf(['app', 'title', 'artist', 'custom']),
        fallback: 'app',
    }),
    discordCustomName: text('discord-custom-name', ''),
    discordLine1: discordLine('discord-line-1', 'title'),
    discordLine2: discordLine('discord-line-2', 'artist'),
    discordLine3: discordLine('discord-line-3', 'album'),
    discordBadge: flag('discord-badge', true),
    discordProgress: flag('discord-progress', true),
    discordLinkLines: flag('discord-link-lines', false),
    discordLinkBadge: flag('discord-link-badge', false),
    discordLinkCover: flag('discord-link-cover', false),
    discordButton1: discordButton('discord-button-1', 'listen'),
    discordButton2: discordButton('discord-button-2', 'off'),
};

export type SettingName = keyof typeof SETTINGS;
export type Settings = { [K in SettingName]: (typeof SETTINGS)[K] extends SettingDef<infer T> ? T : never };

const AUTOPLAY_RESET_FLAG = 'autoplay-enabled-reset-v1';

export const runSettingsMigrations = (): void => {
    if (localStorage.getItem(AUTOPLAY_RESET_FLAG)) return;
    localStorage.removeItem(SETTINGS.autoplay.key);
    localStorage.setItem(AUTOPLAY_RESET_FLAG, '1');
};
