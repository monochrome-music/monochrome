import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getShortcutKeys, matchesShortcut } from '../shortcutKeys.ts';
import { keyboardShortcuts } from '../storage.js';

const KEY = 'keyboard-shortcuts';
const press = (key, modifiers = {}) => new KeyboardEvent('keydown', { key, ...modifiers });
const signature = ({ key, shift, ctrl, alt }) => [key.toLowerCase(), shift, ctrl, alt].join();

describe('keyboard shortcuts', () => {
    beforeEach(() => localStorage.removeItem(KEY));
    afterEach(() => localStorage.removeItem(KEY));

    test('no two actions start with the same keys', () => {
        const signatures = Object.values(keyboardShortcuts.getDefaultShortcuts()).map(signature);
        expect(signatures.filter((value, index) => signatures.indexOf(value) !== index)).toEqual([]);
    });

    test('every action has keys, a name, and a group', () => {
        for (const [action, { key, description, group }] of Object.entries(keyboardShortcuts.getDefaultShortcuts())) {
            expect([action, Boolean(key && description && group)]).toEqual([action, true]);
        }
    });

    test('taking the keys of another action leaves that action without keys', () => {
        const displaced = keyboardShortcuts.setShortcut('mute', { key: 'F', shift: false, ctrl: false, alt: false });
        expect(displaced).toEqual(['Toggle Full Screen']);
        expect(keyboardShortcuts.getShortcuts().mute.key).toBe('F');
        expect(getShortcutKeys(keyboardShortcuts.getShortcuts().fullscreen)).toEqual([]);
    });

    test('a new action does not take keys that were chosen before it existed', () => {
        const { queue } = keyboardShortcuts.getDefaultShortcuts();
        localStorage.setItem(KEY, JSON.stringify({ queue: { ...queue, key: 'f' } }));
        expect(keyboardShortcuts.getShortcuts().queue.key).toBe('f');
        expect(keyboardShortcuts.getShortcuts().fullscreen.key).toBe(null);
    });

    test('modifiers have to match, and Command counts as Ctrl', () => {
        const { commandPalette, likeTrack, openTrackAlbum } = keyboardShortcuts.getDefaultShortcuts();
        expect(matchesShortcut(press('k', { ctrlKey: true }), commandPalette)).toBe(true);
        expect(matchesShortcut(press('k', { metaKey: true }), commandPalette)).toBe(true);
        expect(matchesShortcut(press('k'), commandPalette)).toBe(false);
        expect(matchesShortcut(press('h', { ctrlKey: true }), likeTrack)).toBe(false);
        expect(matchesShortcut(press('A', { shiftKey: true }), openTrackAlbum)).toBe(false);
    });

    test('a symbol works on keyboards that need Shift for it', () => {
        const { shortcutsHelp } = keyboardShortcuts.getDefaultShortcuts();
        expect(matchesShortcut(press('?', { shiftKey: true }), shortcutsHelp)).toBe(true);
        expect(matchesShortcut(press('?'), shortcutsHelp)).toBe(true);
    });
});
