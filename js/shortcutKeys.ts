export interface ShortcutBinding {
    key?: string | null;
    shift?: boolean;
    ctrl?: boolean;
    alt?: boolean;
    description?: string;
}

const KEY_LABELS: Record<string, string> = {
    ' ': 'Space',
    arrowup: '↑',
    arrowdown: '↓',
    arrowleft: '←',
    arrowright: '→',
    escape: 'Esc',
    backspace: 'Backspace',
    delete: 'Delete',
    insert: 'Insert',
    home: 'Home',
    end: 'End',
    pageup: 'Page Up',
    pagedown: 'Page Down',
    tab: 'Tab',
    enter: 'Enter',
    capslock: 'Caps Lock',
    shift: 'Shift',
    control: 'Ctrl',
    alt: 'Alt',
    meta: 'Meta',
    contextmenu: 'Context Menu',
};

const ARIA_KEY_LABELS: Record<string, string> = {
    ' ': 'Space',
    arrowup: 'ArrowUp',
    arrowdown: 'ArrowDown',
    arrowleft: 'ArrowLeft',
    arrowright: 'ArrowRight',
    escape: 'Escape',
    backspace: 'Backspace',
    delete: 'Delete',
    insert: 'Insert',
    home: 'Home',
    end: 'End',
    pageup: 'PageUp',
    pagedown: 'PageDown',
    tab: 'Tab',
    enter: 'Enter',
    capslock: 'CapsLock',
    shift: 'Shift',
    control: 'Control',
    alt: 'Alt',
    meta: 'Meta',
};

const formatKey = (key: string): string => KEY_LABELS[key.toLowerCase()] || key.toUpperCase();

/**
 * Lists the key labels of a shortcut, modifiers first, for example ['Shift', 'N'].
 */
export function getShortcutKeys(shortcut?: ShortcutBinding | null): string[] {
    if (!shortcut?.key) return [];
    const keys = [
        shortcut.ctrl ? 'Ctrl' : '',
        shortcut.alt ? 'Alt' : '',
        shortcut.shift ? 'Shift' : '',
        formatKey(shortcut.key),
    ].filter(Boolean);
    return [...new Set(keys)];
}

/**
 * Formats a shortcut binding into an ARIA aria-keyshortcuts string (for example 'Shift+ArrowRight').
 */
export function formatShortcutAria(shortcut?: ShortcutBinding | null): string {
    if (!shortcut?.key) return '';
    const rawKey = shortcut.key.toLowerCase();
    const keyPart = ARIA_KEY_LABELS[rawKey] || (rawKey.length === 1 ? rawKey : shortcut.key);
    const parts = [
        shortcut.ctrl ? 'Control' : '',
        shortcut.alt ? 'Alt' : '',
        shortcut.shift ? 'Shift' : '',
        keyPart,
    ].filter(Boolean);
    return [...new Set(parts)].join('+');
}
