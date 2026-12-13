import type { Shortcut } from '@/engine/storage/shortcuts-schema';

const KEY_NAMES: Record<string, string> = {
    ' ': 'Space',
    arrowright: '→',
    arrowleft: '←',
    arrowup: '↑',
    arrowdown: '↓',
    escape: 'Esc',
    control: 'Ctrl',
    shift: 'Shift',
};

const MODIFIERS = new Set(['control', 'shift', 'alt', 'meta']);

const keyName = (key: string): string => KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key);

export const shortcutParts = (shortcut: Shortcut): string[] => {
    const parts = [
        shortcut.ctrl && shortcut.key !== 'control' ? 'Ctrl' : null,
        shortcut.alt ? 'Alt' : null,
        shortcut.shift && shortcut.key !== 'shift' ? 'Shift' : null,
        keyName(shortcut.key),
    ];
    return parts.filter((part): part is string => part !== null);
};

export const fromKeyboardEvent = (event: KeyboardEvent): Pick<Shortcut, 'key' | 'shift' | 'ctrl' | 'alt'> | null => {
    const key = event.key.toLowerCase();
    if (MODIFIERS.has(key)) return null;
    return { key, shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey, alt: event.altKey };
};

export const sameShortcut = (a: Shortcut, b: Shortcut): boolean =>
    a.key === b.key && a.shift === b.shift && a.ctrl === b.ctrl && a.alt === b.alt;
