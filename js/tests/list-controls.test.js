import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { listControls } from '../ui/listControls.js';

const SONGS = [
    { title: 'Beta', bpm: 90, genre: 'Jazz' },
    { title: 'Alpha', bpm: 140, genre: 'Rock' },
    { title: 'Gamma', bpm: null, genre: 'Rock' },
];
let page;
let count = 0;

/** Shows a list in a new container and records the titles after every render. */
async function setup(items, options = {}) {
    const id = `list-${++count}`;
    page.innerHTML = `<div id="${id}"></div>`;
    const container = page.firstElementChild;
    const render = vi.fn((shown) => {
        container.textContent = shown.map(({ title }) => title).join();
    });
    const show = (next = {}) =>
        listControls.setupListControls(id, {
            key: 'test',
            items,
            noun: 'Songs',
            orderLabel: 'Order',
            render,
            ...options,
            ...next,
        });
    return { container, controls: await show(), show, render };
}
const choose = (element, value) => {
    element.value = value;
    element.dispatchEvent(new Event('change', { bubbles: true }));
};

describe('list controls', () => {
    beforeEach(() => {
        localStorage.removeItem('list-sort-test');
        page = document.createElement('div');
        document.body.append(page);
    });
    afterEach(() => page.remove());

    test('a list without items or details still renders', async () => {
        const { render, controls } = await setup([]);
        expect(render).toHaveBeenCalledTimes(1);
        expect(controls.host.hidden).toBe(true);
    });

    test('the chosen order is remembered for the next visit', async () => {
        const { container, controls } = await setup(SONGS);
        choose(controls.select, 'title');
        await vi.waitFor(() => expect(container.textContent).toBe('Alpha,Beta,Gamma'));
        const next = await setup(SONGS);
        expect(next.container.textContent).toBe('Alpha,Beta,Gamma');
    });

    test('filters combine, and clearing them brings everything back', async () => {
        const { container, controls } = await setup(SONGS);
        choose(controls.panel.querySelector('select[data-filter="genre"]'), 'Rock');
        choose(controls.panel.querySelector('[data-filter="bpm"][data-limit="min"]'), '100');
        await vi.waitFor(() => expect(container.textContent).toBe('Alpha'));
        controls.panel.querySelector('[data-clear-filters]').click();
        await vi.waitFor(() => expect(container.textContent).toBe('Beta,Alpha,Gamma'));
    });

    test('a filter without results says so', async () => {
        const { container, controls } = await setup(SONGS);
        controls.input.value = 'nothing';
        controls.input.dispatchEvent(new Event('input'));
        await vi.waitFor(() => expect(container.textContent).toContain('Nothing Matches'));
    });

    test('another list in the same place starts without the old filters', async () => {
        const { container, controls, show } = await setup(SONGS);
        choose(controls.panel.querySelector('select[data-filter="genre"]'), 'Jazz');
        await vi.waitFor(() => expect(container.textContent).toBe('Beta'));
        controls.button.click();
        await show({ key: 'other' });
        expect(controls.panel.hidden).toBe(true);
        expect(container.textContent).toBe('Beta,Alpha,Gamma');
    });
});
