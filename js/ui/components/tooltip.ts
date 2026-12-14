const TOOLTIP_ID = 'mono-tooltip';
const ICON_CONTROL = ':is(button, a, [role="button"]):is([aria-label], [aria-labelledby])';
const TRUNCATED_TEXT =
    '.card-title a, .card-subtitle, .track-title, .track-item-details .artist, .now-playing-bar .artist, .now-playing-bar .album, .pinned-item-name';
const TARGET_SELECTOR = `[data-tooltip], ${ICON_CONTROL}, ${TRUNCATED_TEXT}`;

let initialized = false;

const normalize = (value: string | null | undefined): string => value?.replace(/\s+/g, ' ').trim() ?? '';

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

function tooltipText(target: HTMLElement): string {
    if (target.dataset.tooltip) return normalize(target.dataset.tooltip);
    if (target.matches(TRUNCATED_TEXT) && target.scrollWidth > target.clientWidth) return normalize(target.textContent);
    if (target.matches(ICON_CONTROL) && target.querySelector('svg, img') && !normalize(target.textContent)) {
        return accessibleName(target);
    }
    return '';
}

function positionTooltip(target: HTMLElement, tip: HTMLElement): void {
    const rect = target.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const inset = 8;
    const top = rect.top - height >= inset ? rect.top - height : rect.bottom;
    const left = rect.left + (rect.width - width) / 2;
    const x = Math.max(inset, Math.min(left, window.innerWidth - width - inset));
    const y = Math.max(inset, Math.min(top, window.innerHeight - height - inset));
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

export function initTooltips(): void {
    if (initialized) return;
    initialized = true;

    document.querySelectorAll('[title]').forEach(convertNativeTitle);
    const tip = document.createElement('div');
    tip.id = TOOLTIP_ID;
    tip.className = 'mono-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.setAttribute('aria-hidden', 'true');
    document.body.append(tip);

    let active: HTMLElement | null = null;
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
        delete tip.dataset.open;
        tip.setAttribute('aria-hidden', 'true');
    }

    function show(target: HTMLElement): void {
        const text = tooltipText(target);
        if (!text || !target.isConnected || !target.checkVisibility()) return;
        if (active !== target) hide();
        active = target;
        tip.textContent = text;
        positionTooltip(target, tip);
        tip.dataset.open = '';
        tip.removeAttribute('aria-hidden');
        const descriptions = normalize(target.getAttribute('aria-describedby'));
        if (
            accessibleName(target).toLowerCase() !== text.toLowerCase() &&
            !descriptions.split(' ').includes(TOOLTIP_ID)
        ) {
            target.setAttribute('aria-describedby', [descriptions, TOOLTIP_ID].filter(Boolean).join(' '));
        }
    }

    new MutationObserver((mutations) => {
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
                if (node.hasAttribute('title')) convertNativeTitle(node);
                node.querySelectorAll('[title]').forEach(convertNativeTitle);
            }
        }
        if (!active) return;
        if (!active.isConnected || !active.checkVisibility() || !tooltipText(active)) hide();
        else if (tooltipText(active) !== tip.textContent) show(active);
    }).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['title', 'data-tooltip', 'aria-label', 'class', 'hidden'],
    });

    function targetOf(node: EventTarget | null): HTMLElement | null {
        return node instanceof Element ? node.closest<HTMLElement>(TARGET_SELECTOR) : null;
    }

    document.addEventListener('pointerover', (event) => {
        if (event.pointerType === 'touch' || tip.contains(event.target as Node)) return;
        const target = targetOf(event.target);
        if (!target || hovered === target || !tooltipText(target)) return;
        clearTimeout(hoverTimer);
        hovered = target;
        hoverTimer = setTimeout(() => show(target), 260);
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
