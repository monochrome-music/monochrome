const TOOLTIP_ID = 'mono-tooltip';
let tooltipEl: HTMLDivElement | null = null;
let activeTarget: HTMLElement | null = null;
let showTimer: ReturnType<typeof setTimeout> | null = null;
let initialized = false;

function getTooltipElement(): HTMLDivElement {
    if (tooltipEl && tooltipEl.isConnected) return tooltipEl;
    tooltipEl = document.createElement('div');
    tooltipEl.id = TOOLTIP_ID;
    tooltipEl.className = 'mono-tooltip';
    tooltipEl.setAttribute('role', 'tooltip');
    tooltipEl.hidden = true;
    document.body.appendChild(tooltipEl);
    return tooltipEl;
}

function normalizeLabel(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
}

function convertNativeTitle(el: Element): void {
    if (el.tagName === 'IFRAME' || el.tagName === 'SVG' || el.closest('svg')) return;
    const rawTitle = el.getAttribute('title');
    if (!rawTitle) return;
    const text = normalizeLabel(rawTitle);
    el.removeAttribute('title');
    if (!text) return;

    el.setAttribute('data-tooltip', text);
    if (el instanceof HTMLElement && !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) {
        const visibleText = normalizeLabel(el.textContent || '');
        if (!visibleText) {
            el.setAttribute('aria-label', text);
        }
    }
}

function positionTooltip(target: HTMLElement, tip: HTMLDivElement): void {
    const rect = target.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const gap = 8;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    let top = rect.top - tipRect.height - gap;
    let placement = 'top';
    if (top < 8 && rect.bottom + tipRect.height + gap < viewportH - 8) {
        top = rect.bottom + gap;
        placement = 'bottom';
    }
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - tipRect.width / 2, viewportW - tipRect.width - 8));

    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(left)}px`;
    tip.dataset.placement = placement;
}

function hideTooltip(): void {
    if (showTimer) {
        clearTimeout(showTimer);
        showTimer = null;
    }
    if (activeTarget) {
        if (activeTarget.getAttribute('aria-describedby') === TOOLTIP_ID) {
            activeTarget.removeAttribute('aria-describedby');
        }
        activeTarget = null;
    }
    if (tooltipEl) {
        tooltipEl.hidden = true;
        tooltipEl.classList.remove('is-visible');
    }
}

function showTooltip(target: HTMLElement): void {
    const text = normalizeLabel(target.getAttribute('data-tooltip') || '');
    if (!text) return;

    const tip = getTooltipElement();
    tip.textContent = text;
    tip.hidden = false;
    positionTooltip(target, tip);
    tip.classList.add('is-visible');

    activeTarget = target;
    const accessibleName = normalizeLabel(target.getAttribute('aria-label') || target.textContent || '');
    if (accessibleName.toLowerCase() !== text.toLowerCase() && !target.hasAttribute('aria-describedby')) {
        target.setAttribute('aria-describedby', TOOLTIP_ID);
    }
}

/**
 * Replaces native browser title tooltips with accessible themed tooltips and preserves accessible names.
 */
export function initTooltips(root: ParentNode = document): void {
    root.querySelectorAll('[title]').forEach(convertNativeTitle);

    if (initialized) return;
    initialized = true;

    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            if (
                mutation.type === 'attributes' &&
                mutation.attributeName === 'title' &&
                mutation.target instanceof Element
            ) {
                convertNativeTitle(mutation.target);
            } else if (mutation.type === 'childList') {
                for (const node of mutation.addedNodes) {
                    if (!(node instanceof Element)) continue;
                    if (node.hasAttribute('title')) {
                        convertNativeTitle(node);
                    }
                    node.querySelectorAll('[title]').forEach(convertNativeTitle);
                }
            }
        }
    });
    observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['title'],
    });

    document.addEventListener(
        'pointerenter',
        (event) => {
            const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-tooltip]') : null;
            if (!target) return;
            if (showTimer) clearTimeout(showTimer);
            showTimer = setTimeout(() => showTooltip(target), 260);
        },
        true
    );

    document.addEventListener(
        'pointerleave',
        (event) => {
            const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-tooltip]') : null;
            if (target && target === activeTarget) {
                hideTooltip();
            } else if (target && showTimer) {
                clearTimeout(showTimer);
                showTimer = null;
            }
        },
        true
    );

    document.addEventListener(
        'focusin',
        (event) => {
            const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-tooltip]') : null;
            if (target && target.matches(':focus-visible')) {
                showTooltip(target);
            }
        },
        true
    );

    document.addEventListener(
        'focusout',
        () => {
            hideTooltip();
        },
        true
    );

    document.addEventListener(
        'keydown',
        (event) => {
            if (event.key === 'Escape' && activeTarget) {
                hideTooltip();
            }
        },
        true
    );

    document.addEventListener('scroll', hideTooltip, true);
}
