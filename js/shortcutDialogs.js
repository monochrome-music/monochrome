import { SVG_RESET } from './icons.ts';
import { getShortcutKeys } from './shortcutKeys.ts';
import { showNotification } from './notifications.js';
import { keyboardShortcuts } from './storage.js';

export { getShortcutKeys };

const RECORDING_TIMEOUT_MS = 5000;
const MODIFIER_KEYS = ['Control', 'Shift', 'Alt', 'Meta'];

const keysHTML = (shortcut) =>
    getShortcutKeys(shortcut)
        .map((key) => `<kbd>${key}</kbd>`)
        .join('') || '<span class="shortcut-unset">Not Set</span>';

const getShortcutRows = () => {
    const current = keyboardShortcuts.getShortcuts();
    return Object.entries(keyboardShortcuts.getDefaultShortcuts()).map(([action, { description, group }]) => ({
        action,
        description,
        group,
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

    const save = (action, keys) => {
        const displaced = keyboardShortcuts.setShortcut(action, keys);
        if (displaced.length) showNotification(`“${displaced.join('”, “')}” No Longer Has a Shortcut.`);
        record(null);
        window.dispatchEvent(new Event('shortcuts-changed'));
    };

    const render = () => {
        list.innerHTML = getShortcutRows()
            .map(({ action, description, group, shortcut }, index, rows) => {
                const isRecording = recordingAction === action;
                const heading = group === rows[index - 1]?.group ? '' : `<h4 class="shortcut-group">${group}</h4>`;
                return `${heading}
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
            save(action, keyboardShortcuts.getDefaultShortcuts()[action]);
        }
    };

    const handleKeyDown = (event) => {
        if (!recordingAction) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (MODIFIER_KEYS.includes(event.key)) return;
        save(recordingAction, {
            key: event.key,
            shift: event.shiftKey,
            ctrl: event.ctrlKey || event.metaKey,
            alt: event.altKey,
        });
    };

    const close = () => {
        clearTimeout(recordingTimeout);
        window.removeEventListener('keydown', handleKeyDown, true);
        modal.classList.remove('active');
    };
    document.getElementById('reset-shortcuts-btn').onclick = () => {
        keyboardShortcuts.resetShortcuts();
        window.dispatchEvent(new Event('shortcuts-changed'));
        record(null);
    };
    modal.querySelector('.close-customize-shortcuts').onclick = close;
    modal.querySelector('.modal-overlay').onclick = close;

    window.addEventListener('keydown', handleKeyDown, true);
    render();
    modal.classList.add('active');
}
