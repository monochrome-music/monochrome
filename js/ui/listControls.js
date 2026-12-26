import { SVG_ARROW_DOWN, SVG_ARROW_UP, SVG_CLOSE, SVG_FILTER, SVG_SEARCH } from '../icons.js';
import {
    countActiveFilters,
    filterItems,
    getFilterFields,
    getSortFields,
    sortItems,
    startsDescending,
} from '../listSort.js';
import { soundData } from '../soundData.js';
import { debounce } from '../scheduling.js';
import { escapeHtml } from '../text.js';
import { createPlaceholder } from '../trackMarkup.js';

const STORAGE_PREFIX = 'list-sort-';
const TYPING_DELAY_MS = 150;
/** Offered while the values are still being looked up, so a saved order survives the wait. */
const SOUND_FIELDS = [
    { id: 'bpm', label: 'Tempo' },
    { id: 'key', label: 'Key' },
];
const NO_MATCHES = 'Nothing Matches Your Filters. Try Fewer Words or Clear the Filters.';

function readSort(key, fallback) {
    try {
        return { ...fallback, ...JSON.parse(localStorage.getItem(STORAGE_PREFIX + key)) };
    } catch {
        return { ...fallback };
    }
}

/**
 * One button for a list. It opens a panel above the list with a text filter, the order, and filters for the details
 * that the items have.
 */
class ListControls {
    constructor(containerId) {
        this.containerId = containerId;
        this.query = '';
        this.filters = {};
        this.panelHTML = null;
        const container = this.container;
        this.host = document.getElementById(`${containerId}-controls`);
        if (!this.host) {
            this.host = document.createElement('div');
            const parent = container.parentElement;
            // On a page with tabs the button shares their row, so it takes no space of its own
            if (parent.matches('[role="tabpanel"]')) {
                this.host.classList.add('is-beside-tabs');
                parent.prepend(this.host);
            } else container.before(this.host);
        }
        this.host.classList.add('list-controls');
        this.host.insertAdjacentHTML(
            'afterbegin',
            `<button type="button" class="btn-icon list-controls-btn" data-tooltip="Sort and Filter" aria-label="Sort and Filter" aria-expanded="false" aria-controls="${containerId}-filters">${SVG_FILTER(20)}</button>`
        );
        this.panel = document.createElement('div');
        this.panel.id = `${containerId}-filters`;
        this.panel.className = 'list-filters';
        this.panel.setAttribute('role', 'group');
        this.panel.setAttribute('aria-label', 'Sort and Filter');
        this.panel.hidden = true;
        this.panel.innerHTML = `
            <form class="track-list-search-container" novalidate>
                ${SVG_SEARCH(18, { class: 'search-icon' })}
                <input type="search" class="track-list-search-input" autocomplete="off" autocapitalize="off" spellcheck="false">
                <button type="button" class="search-clear-btn" aria-label="Clear Text" hidden>${SVG_CLOSE(18)}</button>
            </form>
            <div class="form-field">
                <label for="${containerId}-sort">Sort By</label>
                <div class="list-sort">
                    <select id="${containerId}-sort"></select>
                    <button type="button" class="btn-icon list-direction-btn"></button>
                </div>
            </div>
            <div class="list-filter-fields"></div>
            <button type="button" class="btn-text" data-clear-filters>${SVG_CLOSE(16)}<span>Clear Filters</span></button>`;
        container.before(this.panel);

        this.button = this.host.querySelector('.list-controls-btn');
        this.form = this.panel.querySelector('form');
        this.input = this.panel.querySelector('input');
        this.clearButton = this.panel.querySelector('.search-clear-btn');
        this.select = this.panel.querySelector('select');
        this.directionButton = this.panel.querySelector('.list-direction-btn');
        this.fields = this.panel.querySelector('.list-filter-fields');
        this.clearFiltersButton = this.panel.querySelector('[data-clear-filters]');
        this._bind();
    }

    /** Reordering replaces the list element, so it is looked up every time. */
    get container() {
        return document.getElementById(this.containerId);
    }

    get isInFirstOrder() {
        return this.sort.field === 'order' && !this.sort.isDescending;
    }

    get isFiltered() {
        return Boolean(this.query.trim()) || countActiveFilters(this.filters) > 0;
    }

    _bind() {
        const applySoon = debounce(() => void this.apply(), TYPING_DELAY_MS);
        this.form.addEventListener('submit', (event) => event.preventDefault());
        this.input.addEventListener('input', () => {
            this.query = this.input.value;
            this.clearButton.hidden = !this.query;
            applySoon();
        });
        this.clearButton.addEventListener('click', () => {
            this.input.value = '';
            this.input.dispatchEvent(new Event('input'));
            this.input.focus();
        });
        this.button.addEventListener('click', () => this._setOpen(this.panel.hidden));
        this.panel.addEventListener('keydown', (event) => {
            // An open menu inside the panel closes first
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            event.stopPropagation();
            this._setOpen(false);
            this.button.focus();
        });
        this.select.addEventListener('change', () => {
            this._setSort({ field: this.select.value, isDescending: startsDescending(this.select.value) });
        });
        this.directionButton.addEventListener('click', () => {
            this._setSort({ ...this.sort, isDescending: !this.sort.isDescending });
        });
        this.fields.addEventListener('change', ({ target }) => {
            const { filter, limit } = target.dataset;
            if (!filter) return;
            if (limit) {
                const value = target.value === '' ? null : Number(target.value);
                this.filters[filter] = { ...this.filters[filter], [limit]: value };
            } else {
                this.filters[filter] = target.value;
            }
            void this.apply();
        });
        this.clearFiltersButton.addEventListener('click', () => {
            this.filters = {};
            this.query = this.input.value = '';
            this.clearButton.hidden = true;
            this._renderPanel(true);
            void this.apply();
            this.button.focus();
        });
    }

    _setOpen(isOpen) {
        this.panel.hidden = !isOpen;
        this.button.setAttribute('aria-expanded', String(isOpen));
    }

    _setSort(sort) {
        this.sort = sort;
        localStorage.setItem(STORAGE_PREFIX + this.options.key, JSON.stringify(sort));
        this.options.onSort?.(sort.field);
        void this.apply();
    }

    async update(options) {
        if (this.options?.key !== options.key) {
            this.sort = readSort(options.key, { field: 'order', isDescending: false, ...options.defaultSort });
            this.filters = {};
            if (!options.keepsQuery) {
                this.query = this.input.value = '';
                this._setOpen(false);
            }
        }
        this.options = options;
        this.items = options.items;
        void soundData.request(this.items);
        const label = `Filter ${options.noun}`;
        this.input.placeholder = label;
        this.input.setAttribute('aria-label', label);
        this.clearButton.hidden = !this.query;
        this.form.hidden = options.hasSearch === false;
        this.host.hidden = this.items.length < 2 && !options.isAlwaysShown;
        if (this.host.hidden) this._setOpen(false);
        this._renderOptions();
        this._renderPanel();
        await this.apply();
    }

    /** Reads the items again after their details changed, for example when a tempo became known. */
    async refresh() {
        if (!this.options) return;
        this._renderOptions();
        this._renderPanel();
        if (this.isFiltered || this.sort.field !== 'order') await this.apply();
    }

    _renderOptions() {
        const { orderLabel } = this.options;
        const always = this.items.some((item) => item.isLocal || soundData.isPending(item)) ? SOUND_FIELDS : [];
        const fields = [...(orderLabel ? [{ id: 'order', label: orderLabel }] : []), ...getSortFields(this.items)];
        for (const field of always) if (!fields.some(({ id }) => id === field.id)) fields.push(field);
        if (this.items.length && !fields.some(({ id }) => id === this.sort.field)) {
            // The saved order does not exist here, for example when no song has a tempo any more
            this.sort = { field: fields[0]?.id || 'order', isDescending: false };
        }
        const html = fields.map(({ id, label }) => `<option value="${id}">${escapeHtml(label)}</option>`).join('');
        if (html !== this._optionsHTML) this.select.innerHTML = this._optionsHTML = html;
        this.select.value = this.sort.field;
    }

    _renderPanel(isForced = false) {
        const fields = getFilterFields(this.items);
        // A choice that left the list would hide everything without a way to see why
        for (const id of Object.keys(this.filters)) {
            const field = fields.find((candidate) => candidate.id === id);
            if (!field || (field.values && this.filters[id] && !field.values.includes(this.filters[id]))) {
                delete this.filters[id];
            }
        }

        const html = fields
            .map(({ id, label, values, isRange, min, max }) => {
                const inputId = `${this.containerId}-filter-${id}`;
                if (isRange) {
                    const field = (limit, name, hint) =>
                        `<input type="number" inputmode="numeric" class="text-input" data-filter="${id}" data-limit="${limit}" min="0" aria-label="${name} ${label}" placeholder="${hint}">`;
                    return `<div class="form-field"><span class="list-filter-label">${label}</span><div class="list-filter-range">${field('min', 'Lowest', min)}<span aria-hidden="true">–</span>${field('max', 'Highest', max)}</div></div>`;
                }
                const options = values.map((value) => `<option>${escapeHtml(value)}</option>`).join('');
                return `<div class="form-field"><label for="${inputId}">${label}</label><select id="${inputId}" data-filter="${id}"><option value="">Any</option>${options}</select></div>`;
            })
            .join('');
        if (html === this.panelHTML && !isForced) return;
        this.panelHTML = html;
        this.fields.innerHTML = html;
        this.fields.querySelectorAll('[data-filter]').forEach((input) => {
            const { filter, limit } = input.dataset;
            input.value = (limit ? this.filters[filter]?.[limit] : this.filters[filter]) ?? '';
        });
    }

    async apply() {
        const { field, isDescending } = this.sort;
        this.select.value = field;
        const label = isDescending ? 'Sort Ascending' : 'Sort Descending';
        this.directionButton.innerHTML = isDescending ? SVG_ARROW_DOWN(20) : SVG_ARROW_UP(20);
        this.directionButton.dataset.tooltip = label;
        this.directionButton.setAttribute('aria-label', label);
        // The panel is closed most of the time, so its button says when it hides something
        const name = this.isFiltered ? 'Sort and Filter, Filters Are On' : 'Sort and Filter';
        this.button.classList.toggle('active', this.isFiltered);
        this.button.dataset.tooltip = name;
        this.button.setAttribute('aria-label', name);
        this.clearFiltersButton.hidden = !this.isFiltered;

        this.shown = sortItems(filterItems(this.items, this), field, isDescending);
        await this.options.render(this.shown, this);
        if (this.shown.length === 0 && this.isFiltered) this.container.innerHTML = createPlaceholder(NO_MATCHES);
    }

    hide() {
        this.host.hidden = true;
        this._setOpen(false);
        this.options = null;
    }
}

const controlsById = new Map();

export const listControls = {
    /**
     * Shows the sort and filter button of a list and renders the list through it, now and after every change.
     *
     * @param {string} containerId The list. An element named `<containerId>-controls` holds the button when it exists.
     * @param {object} options
     * @param {string} options.key Names the list. The order is remembered under this name.
     * @param {object[]} options.items
     * @param {string} options.noun What the list holds, such as "Songs"
     * @param {string} [options.orderLabel] Name of the order that the items came in
     * @param {(items: object[], controls: ListControls) => Promise<void>|void} options.render
     */
    async setupListControls(containerId, options) {
        if (!controlsById.has(containerId)) controlsById.set(containerId, new ListControls(containerId));
        const controls = controlsById.get(containerId);
        await controls.update(options);
        return controls;
    },

    getListControls: (containerId) => controlsById.get(containerId),

    /** Reads the items of every list again after their details changed. */
    async refreshListControls() {
        await Promise.all([...controlsById.values()].map((controls) => controls.refresh()));
    },

    /** Hides the sort and filter buttons of a page while other content loads, and forgets their text and filters. */
    hideListControls(page) {
        for (const controls of controlsById.values()) if (page.contains(controls.host)) controls.hide();
    },
};
