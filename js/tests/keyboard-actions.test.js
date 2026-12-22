import { beforeAll, describe, expect, test, vi } from 'vitest';
import page from '../../index.html?raw';
import { keyboardShortcuts } from '../storage.js';

/** These only change what a click on a track does. */
const HANDLED_ON_CLICK = ['multiSelectToggle', 'multiSelectRange'];

describe('keyboard actions', () => {
    let createKeyboardActions;
    let getPages;

    beforeAll(async () => {
        const { body } = new DOMParser().parseFromString(page, 'text/html');
        document.body.append(...body.querySelectorAll('#page-library, #page-settings'));
        ({ createKeyboardActions } = await import('../keyboardActions.js'));
        ({ getPages } = await import('../pageIndex.js'));
    });

    test('every shortcut does something, and every action has a shortcut', () => {
        const actions = createKeyboardActions({}, { closeFullscreen: vi.fn(), toggleCommandPalette: vi.fn() });
        const names = Object.keys(keyboardShortcuts.getDefaultShortcuts());
        expect(Object.keys(actions).sort()).toEqual(names.filter((name) => !HANDLED_ON_CLICK.includes(name)).sort());
    });

    test('the page list includes every library and settings tab', () => {
        const labels = getPages().map(({ label }) => label);
        expect(labels).toEqual(expect.arrayContaining(['Local Files', 'Liked Songs', 'Audio Settings', 'Home']));
        const tabs = document.querySelectorAll('#page-library [role="tab"], #page-settings .settings-tab');
        expect(getPages().filter(({ tabId }) => tabId)).toHaveLength(tabs.length);
    });
});
