import { SVG_CHECK, SVG_CLOSE, SVG_TRASH } from './icons.ts';
import { escapeHtml } from './utils.js';

const CLOSE_SELECTORS = [
    '[data-modal-close]',
    '.modal-close',
    '.btn-close',
    '.modal-x',
    '[id$="-modal-close"]',
    '[id$="-close-btn"]',
    '[id$="-close"]',
    '[id$="-cancel"]',
    '[id$="-cancel-btn"]',
    '.track-info-close-btn',
];

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const stack = [];
let started = false;

const isOpen = (el) => el.isConnected && el.classList.contains('active') && getComputedStyle(el).display !== 'none';

const contentOf = (el) => el.querySelector(':scope > .modal-content') || el.querySelector('.modal-content') || el;

const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);

function decorate(el) {
    const content = contentOf(el);
    if (content.hasAttribute('role')) return;
    content.setAttribute('role', 'dialog');
    content.setAttribute('aria-modal', 'true');
    if (!content.hasAttribute('tabindex')) content.setAttribute('tabindex', '-1');
    const heading = content.querySelector('h1, h2, h3, h4');
    if (heading) {
        heading.id ||= `${el.id || 'modal'}-title-${Math.random().toString(36).slice(2, 7)}`;
        content.setAttribute('aria-labelledby', heading.id);
    }
}

function onOpened(el) {
    if (stack.some((e) => e.el === el)) return;
    decorate(el);
    stack.push({ el, restore: document.activeElement });
    document.documentElement.classList.add('modal-open');
    requestAnimationFrame(() => {
        if (!isOpen(el) || el.contains(document.activeElement)) return;
        const content = contentOf(el);
        const target =
            content.querySelector('[autofocus]') ||
            (matchMedia('(pointer: fine)').matches &&
                [
                    ...content.querySelectorAll(
                        'input:is([type="text"], [type="email"], [type="password"], [type="search"], [type="url"], :not([type])):not([disabled]), textarea'
                    ),
                ].find(visible)) ||
            content;
        target.focus({ preventScroll: true });
    });
}

function onClosed(entry) {
    const i = stack.indexOf(entry);
    if (i === -1) return;
    const wasTop = i === stack.length - 1;
    stack.splice(i, 1);
    if (!stack.length) document.documentElement.classList.remove('modal-open');
    const { restore } = entry;
    const remaining = topModal();
    if (wasTop && restore?.isConnected && (!remaining || remaining.contains(restore))) {
        restore.focus({ preventScroll: true });
    } else if (wasTop && remaining && isOpen(remaining)) {
        contentOf(remaining).focus({ preventScroll: true });
    }
}

function sync() {
    for (const entry of [...stack]) if (!isOpen(entry.el)) onClosed(entry);
    document.querySelectorAll('.modal.active').forEach((el) => {
        if (isOpen(el)) onOpened(el);
    });
}

export function closeModal(el) {
    if (!el) return;
    if (typeof el._modalClose === 'function') return el._modalClose();
    const gone = () => !isOpen(el);
    for (const sel of CLOSE_SELECTORS) {
        const btn = [...el.querySelectorAll(sel)].find(visible);
        if (btn) {
            btn.click();
            if (gone()) return;
        }
    }
    el.querySelector(':scope > .modal-overlay')?.click();
    if (gone()) return;
    el.classList.remove('active');
    if (!el.id) setTimeout(() => el.remove(), 160);
}

export const topModal = () => stack.at(-1)?.el ?? null;

export const hasOpenModal = () => Boolean(document.querySelector('.modal.active'));

export function closeAllModals() {
    for (let i = 0, top; i < 20 && (top = topModal()); i++) closeModal(top);
    document.querySelectorAll('.modal.active').forEach((modal) => modal.classList.remove('active'));
}

function onKeydown(e) {
    if (e.defaultPrevented) return;
    const top = topModal();
    if (!top) return;
    if (e.key === 'Escape') {
        if (e.isComposing || e.target?.tagName === 'SELECT') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        closeModal(top);
        return;
    }
    if (e.key === 'Tab') {
        const content = contentOf(top);
        const items = [...content.querySelectorAll(FOCUSABLE)].filter(
            (item) =>
                item.tabIndex >= 0 && !item.closest('[inert]') && item.checkVisibility({ checkVisibilityCSS: true })
        );
        if (!items.length) {
            e.preventDefault();
            content.focus();
            return;
        }
        const first = items[0];
        const last = items.at(-1);
        if (!content.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
        } else if (e.shiftKey && (document.activeElement === first || document.activeElement === content)) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
        }
    }
}

export function initModals() {
    if (started) return;
    started = true;
    let queued = false;
    new MutationObserver(() => {
        if (queued) return;
        queued = true;
        queueMicrotask(() => {
            queued = false;
            sync();
        });
    }).observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'style'],
    });
    document.addEventListener('keydown', onKeydown);
    sync();
}

export function createModal({ title, content, description, size = 'md', actions = [], className = '', onClose } = {}) {
    initModals();
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-overlay"></div>
        <div class="modal-content modal-${size} ${className}">
            <div class="modal-header">
                <div class="modal-heading">
                    <h3 class="modal-title">${escapeHtml(title || '')}</h3>
                    ${description ? `<p class="modal-description">${escapeHtml(description)}</p>` : ''}
                </div>
                <button type="button" class="modal-x" aria-label="Close">${SVG_CLOSE(18)}</button>
            </div>
            <div class="modal-body"></div>
            ${actions.length ? '<div class="modal-actions"></div>' : ''}
        </div>`;

    const body = modal.querySelector('.modal-body');
    if (typeof content === 'string') body.innerHTML = content;
    else if (content instanceof Node) body.appendChild(content);

    let closed = false;
    const close = () => {
        if (closed) return;
        closed = true;
        modal.classList.remove('active');
        setTimeout(() => modal.remove(), 160);
        onClose?.();
    };
    modal._modalClose = close;

    const footer = modal.querySelector('.modal-actions');
    for (const a of actions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
            a.variant === 'primary' ? 'btn-primary' : a.variant === 'danger' ? 'btn-danger' : 'btn-secondary';
        const icon = a.variant === 'danger' ? SVG_TRASH : a.variant === 'primary' ? SVG_CHECK : SVG_CLOSE;
        btn.innerHTML = icon(16, { 'aria-hidden': 'true' });
        btn.append(a.label);
        btn.addEventListener('click', async () => {
            const keepOpen = (await a.onClick?.({ close, modal, body })) === false;
            if (a.close !== false && !keepOpen) close();
        });
        footer.appendChild(btn);
    }

    modal.querySelector('.modal-overlay').addEventListener('click', close);
    modal.querySelector('.modal-x').addEventListener('click', close);

    document.body.appendChild(modal);
    modal.classList.add('active');
    return { modal, body, close };
}
