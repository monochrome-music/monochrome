const ENHANCED_ATTR = 'data-mono-select-enhanced';
const CHEVRON_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

interface SelectController {
    select: HTMLSelectElement;
    wrapper: HTMLDivElement;
    trigger: HTMLButtonElement;
    labelEl: HTMLSpanElement;
    listbox: HTMLUListElement;
    isOpen: boolean;
    activeIndex: number;
    syncFromSelect: () => void;
    close: (restoreFocus?: boolean) => void;
}

const controllers = new Map<HTMLSelectElement, SelectController>();
let openController: SelectController | null = null;
let globalListenersAttached = false;
let observerStarted = false;

function positionListbox(trigger: HTMLButtonElement, listbox: HTMLUListElement): void {
    const rect = trigger.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const spaceBelow = viewportHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const maxHeight = Math.min(280, Math.max(140, Math.max(spaceBelow, spaceAbove)));

    listbox.style.maxHeight = `${maxHeight}px`;
    listbox.style.minWidth = `${Math.max(rect.width, 160)}px`;
    listbox.style.maxWidth = `${Math.min(360, viewportWidth - 24)}px`;

    const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
    const left = Math.max(12, Math.min(rect.left, viewportWidth - Math.max(rect.width, 160) - 12));
    listbox.style.left = `${left}px`;

    if (openAbove) {
        listbox.style.top = 'auto';
        listbox.style.bottom = `${viewportHeight - rect.top + 6}px`;
        listbox.dataset.placement = 'top';
    } else {
        listbox.style.bottom = 'auto';
        listbox.style.top = `${rect.bottom + 6}px`;
        listbox.dataset.placement = 'bottom';
    }
}

function closeOpenSelect(restoreFocus = false): void {
    if (openController) {
        openController.close(restoreFocus);
    }
}

function attachGlobalListeners(): void {
    if (globalListenersAttached) return;
    globalListenersAttached = true;

    document.addEventListener(
        'pointerdown',
        (event) => {
            if (!openController) return;
            const target = event.target as Node | null;
            if (!target) return;
            if (openController.trigger.contains(target) || openController.listbox.contains(target)) {
                return;
            }
            closeOpenSelect(false);
        },
        true
    );

    window.addEventListener(
        'resize',
        () => {
            if (openController) {
                positionListbox(openController.trigger, openController.listbox);
            }
        },
        { passive: true }
    );

    document.addEventListener(
        'scroll',
        (event) => {
            if (!openController) return;
            if (event.target instanceof Node && openController.listbox.contains(event.target)) {
                return;
            }
            closeOpenSelect(false);
        },
        true
    );
}

/**
 * Replaces a native <select> visually with an accessible custom combobox and listbox,
 * keeping the native <select> as visually hidden form plumbing so existing listeners work.
 */
export function enhanceCustomSelect(select: HTMLSelectElement): void {
    if (select.getAttribute(ENHANCED_ATTR) === '1' || select.multiple || select.hidden) return;
    select.setAttribute(ENHANCED_ATTR, '1');
    attachGlobalListeners();

    const wrapper = document.createElement('div');
    wrapper.className = 'mono-select';
    if (select.className) {
        for (const cls of select.className.split(/\s+/)) {
            if (cls && cls !== 'sr-only-select') {
                wrapper.classList.add(`${cls}-custom`);
            }
        }
    }

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'mono-select-trigger';
    const baseId = select.id || `mono-select-${Math.random().toString(36).slice(2, 8)}`;
    const listboxId = `${baseId}-listbox`;
    trigger.id = `${baseId}-trigger`;
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', listboxId);

    const accessibleName = select.getAttribute('aria-label') || select.getAttribute('data-tooltip') || select.title;
    if (accessibleName) {
        trigger.setAttribute('aria-label', accessibleName);
        if (select.title) {
            select.removeAttribute('title');
        }
    }
    if (select.dataset.tooltip) trigger.dataset.tooltip = select.dataset.tooltip;
    if (select.dataset.tooltipDescription) trigger.dataset.tooltipDescription = select.dataset.tooltipDescription;

    const labelIds = select.getAttribute('aria-labelledby');
    const descriptionIds = select.getAttribute('aria-describedby');
    if (labelIds) trigger.setAttribute('aria-labelledby', labelIds);
    if (descriptionIds) trigger.setAttribute('aria-describedby', descriptionIds);

    const associatedLabel = [...(select.labels ?? [])].find((label) => label.textContent?.trim());
    if (associatedLabel) {
        associatedLabel.id ||= `${baseId}-label`;
        if (!labelIds && !accessibleName) trigger.setAttribute('aria-labelledby', associatedLabel.id);
        associatedLabel.addEventListener('click', (e) => {
            e.preventDefault();
            trigger.focus();
        });
    }

    const labelEl = document.createElement('span');
    labelEl.className = 'mono-select-value';

    const iconEl = document.createElement('span');
    iconEl.className = 'mono-select-chevron';
    iconEl.innerHTML = CHEVRON_SVG;

    trigger.append(labelEl, iconEl);

    const listbox = document.createElement('ul');
    listbox.id = listboxId;
    listbox.className = 'mono-select-listbox';
    listbox.setAttribute('role', 'listbox');
    listbox.hidden = true;
    if (accessibleName) {
        listbox.setAttribute('aria-label', accessibleName);
    }
    const listLabel = trigger.getAttribute('aria-labelledby');
    if (listLabel) listbox.setAttribute('aria-labelledby', listLabel);

    select.classList.add('mono-native-select-plumbing');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');

    select.parentNode?.insertBefore(wrapper, select);
    wrapper.appendChild(select);
    wrapper.appendChild(trigger);

    const controller: SelectController = {
        select,
        wrapper,
        trigger,
        labelEl,
        listbox,
        isOpen: false,
        activeIndex: -1,
        syncFromSelect: () => {
            const selectedOption = select.selectedOptions[0] || select.options[0];
            labelEl.textContent = selectedOption?.textContent?.trim() || 'Select Option';
            trigger.disabled = select.disabled;
            wrapper.classList.toggle('is-disabled', select.disabled);

            const optionNodes = Array.from(listbox.querySelectorAll<HTMLLIElement>('[role="option"]'));
            optionNodes.forEach((node, idx) => {
                const isSelected = node.dataset.value === select.value;
                node.setAttribute('aria-selected', isSelected ? 'true' : 'false');
                node.classList.toggle('is-selected', isSelected);
                if (isSelected) {
                    controller.activeIndex = idx;
                }
            });
        },
        close: (restoreFocus = false) => {
            if (!controller.isOpen) return;
            controller.isOpen = false;
            trigger.setAttribute('aria-expanded', 'false');
            trigger.removeAttribute('aria-activedescendant');
            wrapper.classList.remove('is-open');
            listbox.hidden = true;
            if (listbox.parentNode === document.body) {
                listbox.remove();
            }
            if (openController === controller) {
                openController = null;
            }
            if (restoreFocus) {
                trigger.focus({ preventScroll: true });
            }
        },
    };

    const rebuildOptions = () => {
        listbox.innerHTML = '';
        const options = Array.from(select.options);
        options.forEach((opt, index) => {
            const li = document.createElement('li');
            li.id = `${listboxId}-opt-${index}`;
            li.className = 'mono-select-option';
            li.setAttribute('role', 'option');
            li.dataset.value = opt.value;
            li.setAttribute('aria-selected', opt.selected ? 'true' : 'false');
            if (opt.disabled) {
                li.setAttribute('aria-disabled', 'true');
                li.classList.add('is-disabled');
            }

            const textSpan = document.createElement('span');
            textSpan.className = 'mono-select-option-label';
            textSpan.textContent = opt.textContent?.trim() || opt.value;

            const checkSpan = document.createElement('span');
            checkSpan.className = 'mono-select-option-check';
            checkSpan.innerHTML = CHECK_SVG;

            li.append(textSpan, checkSpan);
            listbox.appendChild(li);
        });
        controller.syncFromSelect();
    };

    const highlightIndex = (nextIndex: number) => {
        const items = Array.from(
            listbox.querySelectorAll<HTMLLIElement>('[role="option"]:not([aria-disabled="true"])')
        );
        if (!items.length) return;
        const clamped = ((nextIndex % items.length) + items.length) % items.length;
        listbox.querySelectorAll('.is-active').forEach((el) => el.classList.remove('is-active'));
        const activeEl = items[clamped];
        activeEl.classList.add('is-active');
        trigger.setAttribute('aria-activedescendant', activeEl.id);
        activeEl.scrollIntoView({ block: 'nearest' });
        controller.activeIndex = clamped;
    };

    const selectOptionElement = (optionEl: HTMLLIElement | null) => {
        if (!optionEl || optionEl.getAttribute('aria-disabled') === 'true') return;
        const nextVal = optionEl.dataset.value ?? '';
        const changed = select.value !== nextVal;
        select.value = nextVal;
        controller.syncFromSelect();
        controller.close(true);
        if (changed) {
            select.dispatchEvent(new Event('change', { bubbles: true }));
        }
    };

    const open = () => {
        if (select.disabled) return;
        if (openController && openController !== controller) {
            openController.close(false);
        }
        rebuildOptions();
        document.body.appendChild(listbox);
        listbox.hidden = false;
        positionListbox(trigger, listbox);
        controller.isOpen = true;
        openController = controller;
        trigger.setAttribute('aria-expanded', 'true');
        wrapper.classList.add('is-open');

        const items = Array.from(
            listbox.querySelectorAll<HTMLLIElement>('[role="option"]:not([aria-disabled="true"])')
        );
        const selectedIdx = Math.max(
            0,
            items.findIndex((item) => item.getAttribute('aria-selected') === 'true')
        );
        highlightIndex(selectedIdx);
    };

    trigger.addEventListener('click', () => {
        if (controller.isOpen) {
            controller.close(false);
        } else {
            open();
        }
    });

    trigger.addEventListener('keydown', (event) => {
        const items = Array.from(
            listbox.querySelectorAll<HTMLLIElement>('[role="option"]:not([aria-disabled="true"])')
        );
        if (!controller.isOpen) {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open();
            }
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            controller.close(true);
        } else if (event.key === 'ArrowDown') {
            event.preventDefault();
            highlightIndex(controller.activeIndex + 1);
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            highlightIndex(controller.activeIndex - 1);
        } else if (event.key === 'Home') {
            event.preventDefault();
            highlightIndex(0);
        } else if (event.key === 'End') {
            event.preventDefault();
            highlightIndex(items.length - 1);
        } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            const active = listbox.querySelector<HTMLLIElement>('.is-active') || items[controller.activeIndex] || null;
            selectOptionElement(active);
        } else if (event.key === 'Tab') {
            controller.close(false);
        } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            const ch = event.key.toLowerCase();
            const start = controller.activeIndex + 1;
            const ordered = [...items.slice(start), ...items.slice(0, start)];
            const match = ordered.find((item) => item.textContent?.trim().toLowerCase().startsWith(ch));
            if (match) {
                highlightIndex(items.indexOf(match));
            }
        }
    });

    listbox.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target.closest<HTMLLIElement>('[role="option"]') : null;
        selectOptionElement(target ?? null);
    });

    listbox.addEventListener('pointermove', (event) => {
        const target =
            event.target instanceof Element
                ? event.target.closest<HTMLLIElement>('[role="option"]:not([aria-disabled="true"])')
                : null;
        if (!target) return;
        const items = Array.from(
            listbox.querySelectorAll<HTMLLIElement>('[role="option"]:not([aria-disabled="true"])')
        );
        const idx = items.indexOf(target);
        if (idx >= 0) {
            highlightIndex(idx);
        }
    });

    const nativeValueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (nativeValueDesc?.get && nativeValueDesc.set) {
        const descriptor = nativeValueDesc;
        Object.defineProperty(select, 'value', {
            configurable: true,
            get() {
                return descriptor.get?.call(this) as string;
            },
            set(nextValue: string) {
                descriptor.set?.call(this, nextValue);
                controller.syncFromSelect();
            },
        });
    }

    select.addEventListener('change', () => controller.syncFromSelect());

    const optionObserver = new MutationObserver(() => {
        rebuildOptions();
    });
    optionObserver.observe(select, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled', 'selected', 'label'],
    });

    rebuildOptions();
    controllers.set(select, controller);
}

/**
 * Enhances all existing and future <select> elements in the document.
 */
export function initCustomSelects(root: ParentNode = document): void {
    root.querySelectorAll<HTMLSelectElement>('select').forEach((select) => {
        enhanceCustomSelect(select);
    });

    if (observerStarted) return;
    observerStarted = true;

    const bodyObserver = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (!(node instanceof Element)) continue;
                if (node instanceof HTMLSelectElement) {
                    enhanceCustomSelect(node);
                } else {
                    node.querySelectorAll<HTMLSelectElement>('select').forEach((sel) => {
                        enhanceCustomSelect(sel);
                    });
                }
            }
        }
    });
    bodyObserver.observe(document.body, { childList: true, subtree: true });
}
