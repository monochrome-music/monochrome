import { keyboardShortcuts } from '../../storage/layout.js';
import type { ShortcutBinding } from '../../shortcutKeys.ts';
import { applyAccessibleDefaults, resolveTooltipMeta } from './tooltipsCatalog.ts';

const TOOLTIP_ID = 'mono-tooltip';
const INTERACTIVE_LINKS =
    '.nav-item a, .mobile-nav-item, .topbar-brand, .row-link, .text-link, .app-download-actions a, .app-download-sources a, .artist-social-link, a.btn-primary, a.btn-secondary';
const ICON_CONTROL = ':is(button, a, [role="button"]):is([aria-label], [aria-labelledby])';
const INTERACTIVE_CONTROLS =
    'button, [role="button"], [role="tab"], [role="slider"], .toggle-switch, .mono-select-trigger, .mono-color-swatch, .filter-chip, .theme-option, .tile, input[type="range"], #page-settings .setting-item :is(input:not([type="hidden"]), textarea), #search-input, #command-palette-input, #track-list-search-input, #library-liked-tracks-search, #party-chat-input';
const TRUNCATED_TEXT =
    '.card-title a, .card-subtitle, .track-title, .track-item-details .artist, .now-playing-bar .artist, .now-playing-bar .album, .pinned-item-name';
const TARGET_SELECTOR = `[data-tooltip], [data-tooltip-description], ${ICON_CONTROL}, ${INTERACTIVE_LINKS}, ${INTERACTIVE_CONTROLS}, ${TRUNCATED_TEXT}`;

let initialized = false;

const normalize = (value: string | null | undefined): string => value?.replace(/\s+/g, ' ').trim() ?? '';

const getShortcut = (action: string): ShortcutBinding | null =>
    (keyboardShortcuts.getShortcutForAction(action) as ShortcutBinding | undefined) ?? null;

function convertNativeTitle(el: Element): void {
    if (el.matches('iframe') || el.closest('svg')) return;
    const title = normalize(el.getAttribute('title'));
    el.removeAttribute('title');
    if (!title) return;
    el.setAttribute('data-tooltip', title);
    if (
        el.matches('button, a, input, select, textarea, [role="button"]') &&
        !el.matches('[aria-label], [aria-labelledby]') &&
        !normalize(el.textContent)
    ) {
        el.setAttribute('aria-label', title);
    }
}

function accessibleName(target: HTMLElement): string {
    const labelIds = normalize(target.getAttribute('aria-labelledby'));
    const referencedText = labelIds
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' ');
    return normalize(referencedText) || normalize(target.getAttribute('aria-label')) || normalize(target.textContent);
}

function getStructuredContent(target: HTMLElement) {
    if (target.matches(TRUNCATED_TEXT) && !target.dataset.tooltip && !target.dataset.tooltipDescription) {
        if (target.scrollWidth > target.clientWidth) {
            return { title: normalize(target.textContent) };
        }
        return null;
    }

    return resolveTooltipMeta(target, getShortcut);
}

function renderTooltipContent(tip: HTMLElement, meta: NonNullable<ReturnType<typeof getStructuredContent>>): void {
    const header = document.createElement('div');
    header.className = 'mono-tooltip-header';

    const titleEl = document.createElement('span');
    titleEl.className = 'mono-tooltip-title';
    titleEl.textContent = meta.title;
    header.append(titleEl);

    if (meta.shortcutKeys?.length) {
        const shortcutEl = document.createElement('span');
        shortcutEl.className = 'mono-tooltip-shortcut';
        for (const key of meta.shortcutKeys) {
            const kbd = document.createElement('kbd');
            kbd.textContent = key;
            shortcutEl.append(kbd);
        }
        header.append(shortcutEl);
    }

    if (meta.description) {
        const descEl = document.createElement('div');
        descEl.className = 'mono-tooltip-description';
        descEl.textContent = meta.description;
        tip.replaceChildren(header, descEl);
    } else {
        tip.replaceChildren(header);
    }

    tip.setAttribute('aria-label', meta.title);
}

function signatureOf(meta: ReturnType<typeof getStructuredContent>): string {
    if (!meta) return '';
    return `${meta.title}|${meta.description || ''}|${(meta.shortcutKeys || []).join('+')}`;
}

function positionTooltip(target: HTMLElement, tip: HTMLElement): void {
    const rect = target.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const inset = 8;
    const offset = 8;
    const canPlaceAbove = rect.top - height - offset >= inset;
    const rawTop = canPlaceAbove ? rect.top - height - offset : rect.bottom + offset;
    const anchorCenter = rect.left + rect.width / 2;
    const rawLeft = anchorCenter - width / 2;
    const x = Math.round(Math.max(inset, Math.min(rawLeft, window.innerWidth - width - inset)));
    const y = Math.round(Math.max(inset, Math.min(rawTop, window.innerHeight - height - inset)));
    const arrowX = Math.round(Math.max(12, Math.min(width - 12, anchorCenter - x)));

    tip.dataset.placement = canPlaceAbove ? 'top' : 'bottom';
    tip.style.setProperty('--tip-x', `${x}px`);
    tip.style.setProperty('--tip-y', `${y}px`);
    tip.style.setProperty('--arrow-x', `${arrowX}px`);
}

export function initTooltips(): void {
    if (initialized) return;
    initialized = true;

    document.querySelectorAll('[title]').forEach(convertNativeTitle);
    applyAccessibleDefaults(document, getShortcut);

    const tip = document.createElement('div');
    tip.id = TOOLTIP_ID;
    tip.className = 'mono-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.setAttribute('aria-hidden', 'true');
    document.body.append(tip);

    let active: HTMLElement | null = null;
    let activeSignature = '';
    let hovered: HTMLElement | null = null;
    let focused: HTMLElement | null = null;
    let hoverTimer: ReturnType<typeof setTimeout> | undefined;

    function hide(): void {
        if (active) {
            const descriptions = normalize(active.getAttribute('aria-describedby'))
                .split(' ')
                .filter((id) => id && id !== TOOLTIP_ID);
            if (descriptions.length) active.setAttribute('aria-describedby', descriptions.join(' '));
            else active.removeAttribute('aria-describedby');
        }
        active = null;
        activeSignature = '';
        delete tip.dataset.open;
        tip.setAttribute('aria-hidden', 'true');
        tip.removeAttribute('aria-label');
    }

    function show(target: HTMLElement): void {
        const meta = getStructuredContent(target);
        if (!meta?.title || !target.isConnected || !target.checkVisibility()) return;
        if (active !== target) hide();
        active = target;
        activeSignature = signatureOf(meta);
        renderTooltipContent(tip, meta);
        positionTooltip(target, tip);
        tip.dataset.open = '';
        tip.removeAttribute('aria-hidden');

        const descriptions = normalize(target.getAttribute('aria-describedby'));
        const hasExtra =
            Boolean(meta.description) ||
            Boolean(meta.shortcutKeys?.length) ||
            accessibleName(target).toLowerCase() !== meta.title.toLowerCase();
        if (hasExtra && !descriptions.split(' ').includes(TOOLTIP_ID)) {
            target.setAttribute('aria-describedby', [descriptions, TOOLTIP_ID].filter(Boolean).join(' '));
        }
    }

    new MutationObserver((mutations) => {
        let addedNodesFound = false;
        for (const mutation of mutations) {
            if (
                mutation.type === 'attributes' &&
                mutation.attributeName === 'title' &&
                mutation.target instanceof Element &&
                mutation.target.hasAttribute('title')
            ) {
                convertNativeTitle(mutation.target);
            }
            for (const node of mutation.addedNodes) {
                if (!(node instanceof Element)) continue;
                addedNodesFound = true;
                if (node.hasAttribute('title')) convertNativeTitle(node);
                node.querySelectorAll('[title]').forEach(convertNativeTitle);
                applyAccessibleDefaults(node, getShortcut);
            }
        }
        if (addedNodesFound && active && !active.isConnected) hide();
        if (!active) return;
        const meta = getStructuredContent(active);
        if (!active.isConnected || !active.checkVisibility() || !meta?.title) hide();
        else if (signatureOf(meta) !== activeSignature) show(active);
    }).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['title', 'data-tooltip', 'data-tooltip-description', 'aria-label', 'class', 'hidden'],
    });

    function targetOf(node: EventTarget | null): HTMLElement | null {
        return node instanceof Element ? node.closest<HTMLElement>(TARGET_SELECTOR) : null;
    }

    document.addEventListener('pointerover', (event) => {
        if (event.pointerType === 'touch' || tip.contains(event.target as Node)) return;
        const target = targetOf(event.target);
        if (!target || hovered === target || !getStructuredContent(target)?.title) return;
        clearTimeout(hoverTimer);
        hovered = target;
        hoverTimer = setTimeout(() => show(target), 220);
    });

    document.addEventListener('pointerout', (event) => {
        if (!hovered || !(event.target instanceof Node)) return;
        if (!hovered.contains(event.target) && !tip.contains(event.target)) return;
        if (
            event.relatedTarget instanceof Node &&
            (hovered.contains(event.relatedTarget) || tip.contains(event.relatedTarget))
        )
            return;
        clearTimeout(hoverTimer);
        const previous = hovered;
        hovered = null;
        if (active === previous && focused !== previous) hide();
    });

    document.addEventListener('focusin', (event) => {
        const target = targetOf(event.target);
        if (target && event.target instanceof Element && event.target.matches(':focus-visible')) {
            clearTimeout(hoverTimer);
            focused = target;
            show(target);
        }
    });

    document.addEventListener('focusout', () => {
        if (active === focused && active !== hovered) hide();
        focused = null;
    });

    document.addEventListener(
        'keydown',
        (event) => {
            if (event.key !== 'Escape' || !active) return;
            hide();
            clearTimeout(hoverTimer);
        },
        true
    );
    document.addEventListener(
        'click',
        () => {
            hide();
            clearTimeout(hoverTimer);
        },
        true
    );
    window.addEventListener('resize', () => {
        if (active) positionTooltip(active, tip);
    });
    document.addEventListener(
        'scroll',
        () => {
            if (active) positionTooltip(active, tip);
        },
        true
    );
}
