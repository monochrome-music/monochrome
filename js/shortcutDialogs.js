import { SVG_RESET } from './icons.ts';
import { keyboardShortcuts } from './storage.js';

const RECORDING_TIMEOUT_MS = 5000;
const MODIFIER_KEYS = ['Control', 'Shift', 'Alt', 'Meta'];
const KEY_LABELS = {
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

const formatKey = (key) => KEY_LABELS[key.toLowerCase()] || key.toUpperCase();

/**
 * Lists the key labels of a shortcut, modifiers first, for example ['Shift', 'N'].
 *
 * @param {{ key?: string|null, shift?: boolean, ctrl?: boolean, alt?: boolean } | undefined} shortcut
 * @returns {string[]}
 */
export function getShortcutKeys(shortcut) {
    if (!shortcut?.key) return [];
    const keys = [
        shortcut.ctrl && 'Ctrl',
        shortcut.alt && 'Alt',
        shortcut.shift && 'Shift',
        formatKey(shortcut.key),
    ].filter(Boolean);
    return [...new Set(keys)];
}

const keysHTML = (shortcut) =>
    getShortcutKeys(shortcut)
        .map((key) => `<kbd>${key}</kbd>`)
        .join('') || '<span class="shortcut-unset">Not Set</span>';

const getShortcutRows = () => {
    const current = keyboardShortcuts.getShortcuts();
    return Object.entries(keyboardShortcuts.getDefaultShortcuts()).map(([action, { description }]) => ({
        action,
        description,
        shortcut: current[action],
    }));
};

/** Opens the dialog that rebinds shortcuts. Recording stops on its own and leaves the binding unchanged. */
export function showCustomizeShortcuts() {
    const modal = document.getElementById('customize-shortcuts-modal');
    const list = document.getElementById('shortcuts-list');
    let recordingAction = null;
    let recordingTimeout = null;

    const record = (action) => {
        clearTimeout(recordingTimeout);
        recordingAction = action;
        if (action) recordingTimeout = setTimeout(() => record(null), RECORDING_TIMEOUT_MS);
        render();
    };

    const render = () => {
        list.innerHTML = getShortcutRows()
            .map(({ action, description, shortcut }) => {
                const isRecording = recordingAction === action;
                return `
                <div class="shortcut-item" data-action="${action}">
                    <span class="shortcut-description">${description}</span>
                    <button type="button" class="shortcut-keys shortcut-record ${isRecording ? 'recording' : ''}" aria-label="Change the Shortcut for ${description}">
                        ${isRecording ? 'Press Keys…' : keysHTML(shortcut)}
                    </button>
                    <button type="button" class="btn-icon shortcut-reset" aria-label="Reset ${description}" data-tooltip="Reset to Default">
                        ${SVG_RESET(18)}
                    </button>
                </div>`;
            })
            .join('');
    };

    list.onclick = (event) => {
        const action = event.target.closest('.shortcut-item')?.dataset.action;
        if (event.target.closest('.shortcut-record')) {
            record(recordingAction === action ? null : action);
        } else if (event.target.closest('.shortcut-reset')) {
            keyboardShortcuts.setShortcut(action, keyboardShortcuts.getDefaultShortcuts()[action]);
            record(null);
        }
    };

    const handleKeyDown = (event) => {
        if (!recordingAction) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (MODIFIER_KEYS.includes(event.key)) return;
        keyboardShortcuts.setShortcut(recordingAction, {
            key: event.key,
            shift: event.shiftKey,
            ctrl: event.ctrlKey || event.metaKey,
            alt: event.altKey,
        });
        record(null);
    };

    const close = () => {
        clearTimeout(recordingTimeout);
        window.removeEventListener('keydown', handleKeyDown, true);
        modal.classList.remove('active');
    };
    document.getElementById('reset-shortcuts-btn').onclick = () => {
        keyboardShortcuts.resetShortcuts();
        record(null);
    };
    modal.querySelector('.close-customize-shortcuts').onclick = close;
    modal.querySelector('.modal-overlay').onclick = close;

    window.addEventListener('keydown', handleKeyDown, true);
    render();
    modal.classList.add('active');
}
