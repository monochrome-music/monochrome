const escapeHtml = (str) =>
    String(str).replace(
        /[&<>"']/g,
        (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );

const SVG_X =
    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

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
    stack.splice(i, 1);
    if (!stack.length) document.documentElement.classList.remove('modal-open');
    const { restore } = entry;
    if (restore?.isConnected && typeof restore.focus === 'function' && !stack.length) {
        restore.focus({ preventScroll: true });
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

export function openModal(el) {
    el?.classList.add('active');
}

export const topModal = () => stack.at(-1)?.el ?? null;

function onKeydown(e) {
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
        const items = [...content.querySelectorAll(FOCUSABLE)].filter(visible);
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
        } else if (e.shiftKey && document.activeElement === first) {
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
    document.addEventListener('keydown', onKeydown, true);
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
                <button type="button" class="modal-x" aria-label="Close">${SVG_X}</button>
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
            a.variant === 'primary' ? 'btn-primary' : a.variant === 'danger' ? 'btn-secondary danger' : 'btn-secondary';
        btn.textContent = a.label;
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

export function removeModal(el) {
    if (!el) return;
    el.classList.remove('active');
    setTimeout(() => el.remove(), 160);
}
