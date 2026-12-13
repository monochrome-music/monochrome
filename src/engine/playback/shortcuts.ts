import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { ShortcutAction } from '@/engine/storage/shortcuts-schema';

type ShortcutHandlers = Partial<Record<ShortcutAction, () => void>>;

const isTyping = (target: EventTarget | null): boolean =>
    target instanceof Element &&
    (target.matches(
        'input:not([type="range"]), textarea, select, [role="combobox"], [role="listbox"], [role="option"], [contenteditable=""], [contenteditable="true"]'
    ) ||
        (target instanceof HTMLElement && target.isContentEditable));

export const installShortcuts = (handlers: () => ShortcutHandlers): (() => void) => {
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.defaultPrevented || isTyping(event.target)) return;
        const key = (event.key || '').toLowerCase();
        const ctrl = event.ctrlKey || event.metaKey;
        const shortcuts = getSetting(SETTINGS.keyboardShortcuts);
        for (const [action, shortcut] of Object.entries(shortcuts) as [
            ShortcutAction,
            (typeof shortcuts)[ShortcutAction],
        ][]) {
            if (!shortcut?.key) continue;
            const matches =
                key === shortcut.key.toLowerCase() &&
                shortcut.shift === event.shiftKey &&
                shortcut.ctrl === ctrl &&
                shortcut.alt === event.altKey;
            if (!matches) continue;
            const handler = handlers()[action];
            if (!handler) return;
            event.preventDefault();
            handler();
            return;
        }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
};
