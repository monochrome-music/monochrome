export interface Shortcut {
    key: string;
    shift: boolean;
    ctrl: boolean;
    alt: boolean;
    description: string;
}

const shortcut = (key: string, description: string, mods: Partial<Pick<Shortcut, 'shift' | 'ctrl' | 'alt'>> = {}) => ({
    key,
    shift: false,
    ctrl: false,
    alt: false,
    description,
    ...mods,
});

export const DEFAULT_SHORTCUTS = {
    playPause: shortcut(' ', 'Play / Pause'),
    seekForward: shortcut('arrowright', 'Seek forward 10s'),
    seekBackward: shortcut('arrowleft', 'Seek backward 10s'),
    nextTrack: shortcut('arrowright', 'Next track', { shift: true }),
    previousTrack: shortcut('arrowleft', 'Previous track', { shift: true }),
    volumeUp: shortcut('arrowup', 'Volume up'),
    volumeDown: shortcut('arrowdown', 'Volume down'),
    mute: shortcut('m', 'Mute / Unmute'),
    shuffle: shortcut('s', 'Toggle shuffle'),
    repeat: shortcut('r', 'Toggle repeat'),
    queue: shortcut('q', 'Open queue'),
    lyrics: shortcut('l', 'Toggle lyrics'),
    search: shortcut('/', 'Focus search'),
    escape: shortcut('escape', 'Close modals'),
    visualizerNext: shortcut(']', 'Next visualizer preset'),
    visualizerPrev: shortcut('[', 'Previous visualizer preset'),
    visualizerCycle: shortcut('\\', 'Toggle visualizer auto-cycle'),
    multiSelectToggle: shortcut('control', 'Toggle track selection (individual)', { ctrl: true }),
    multiSelectRange: shortcut('shift', 'Select track range', { shift: true }),
} satisfies Record<string, Shortcut>;

export type ShortcutAction = keyof typeof DEFAULT_SHORTCUTS;
