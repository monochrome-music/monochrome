import { AUTH_BASE_URL } from './accounts/config.js';
import { showNotification } from './notifications.js';
import { sanitizeHttpUrl } from './security.js';
import { copyText } from './sharing.js';
import { escapeHtml } from './text.js';

const API = `${AUTH_BASE_URL}/api/donations`;
const PENDING_KEY = 'monochrome-pending-donation';
const HISTORY_KEY = 'monochrome-donations';
const DONE = ['confirmed', 'sending', 'finished', 'partially_paid'];
const DEAD = ['failed', 'refunded', 'expired'];
const STEPS = ['Details', 'Send', 'Confirming', 'Received'];

let coins = null;
let pollTimer = null;
let tickTimer = null;
let bound = false;
const cache = new Map();

const $ = (id) => document.getElementById(id);

const fmt = (n) =>
    Number(n)
        .toFixed(8)
        .replace(/\.?0+$/, '');

const usd = (n) => Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

function sanitizeWalletUri(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
        const parsed = new URL(trimmed);
        if (['javascript:', 'data:', 'vbscript:', 'file:'].includes(parsed.protocol)) return '';
        return parsed.href;
    } catch {
        return '';
    }
}

async function api(path = '', init) {
    const res = await fetch(`${API}${path}`, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.message || 'Something Went Wrong. Try Again.'), { data });
    return data;
}

export async function loadDonateGoal() {
    let g;
    try {
        g = await api('/goal');
    } catch {
        return;
    }
    const pct = Math.max(0, Math.min(100, Number(g.percent) || 0));
    const set = (id, fn) => {
        const el = $(id);
        if (el) fn(el);
    };
    set('donate-goal-percent', (el) => (el.textContent = `${pct.toFixed(pct < 10 ? 1 : 0)}%`));
    set('donate-goal-progress', (el) => (el.style.width = `${pct}%`));
    set('donate-goal-raised', (el) => (el.textContent = usd(g.raised)));
    set('donate-goal-target', (el) => {
        const n = Number(g.count) || 0;
        el.textContent = `Raised of ${usd(g.goal)} Goal${n ? ` · ${n} Donation${n === 1 ? '' : 's'}` : ''}`;
    });
    set('donate-supporters', (el) => {
        const seen = new Set();
        const people = (g.supporters || []).filter((s) => {
            const key = s.id || s.name;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
        el.hidden = !people.length;
        el.innerHTML = people.length
            ? `<span class="dn-supporters-label">Thanks to</span>${people
                  .map((p) => {
                      const safeAvatar = p.avatar ? sanitizeHttpUrl(p.avatar, { requireHttps: true }) : '';
                      return `<span class="dn-supporter">${
                          safeAvatar
                              ? `<img src="${escapeHtml(safeAvatar)}" alt="" loading="lazy" />`
                              : `<span class="dn-supporter-initial">${escapeHtml((p.name || '?')[0].toUpperCase())}</span>`
                      }${escapeHtml(p.name)}</span>`;
                  })
                  .join('')}`
            : '';
    });
}

function renderSteps(at, failed = false) {
    const el = $('donate-steps');
    if (!el) return;
    el.innerHTML = STEPS.map((s, i) => {
        const cls = failed && i === at ? 'failed' : i < at || at === STEPS.length ? 'done' : i === at ? 'active' : '';
        return `<li class="${cls}"><span class="dn-step-dot"></span>${s}</li>`;
    }).join('');
}

function selected() {
    return coins?.find((c) => c.code === $('donate-coin')?.value);
}

function renderMin() {
    const c = selected();
    const hint = $('donate-min');
    if (!c || !hint) return;
    hint.innerHTML = `Send at Least <b>${fmt(c.min)} ${escapeHtml(c.code.toUpperCase())}</b>${
        c.minUsd ? ` (≈ ${usd(c.minUsd)})` : ''
    }`;
}

const ICONS = { usdttrc20: 'usdt', usdterc20: 'usdt', usdtsol: 'usdt', usdcsol: 'usdc', bnbbsc: 'bnb' };
const NETWORKS = { usdttrc20: 'trx', usdterc20: 'eth', usdtsol: 'sol', usdcsol: 'sol', usdc: 'eth' };

function safeCoinSlug(slug) {
    return String(slug || '').replace(/[^a-z0-9_-]/gi, '');
}

function coinIcon(code) {
    const net = NETWORKS[code];
    const base = safeCoinSlug(ICONS[code] || code);
    return `<span class="dn-coin-icon"><img src="/images/crypto/${base}.svg" alt="" />${
        net ? `<img class="dn-coin-net" src="/images/crypto/${safeCoinSlug(net)}.svg" alt="" />` : ''
    }</span>`;
}

function coinLabel(c) {
    return `${coinIcon(c.code)}<span class="dn-coin-name">${escapeHtml(c.name)}</span><span class="dn-coin-code">${escapeHtml(
        c.code.replace(/(trc20|erc20|sol|bsc)$/, '').toUpperCase() || c.code.toUpperCase()
    )}</span>`;
}

function renderPicker() {
    const picker = $('donate-coin-picker');
    const c = selected();
    if (!picker || !c) return;
    picker.querySelector('.dn-coin-current').innerHTML = coinLabel(c);
    picker
        .querySelectorAll('[data-coin]')
        .forEach((li) => li.setAttribute('aria-selected', String(li.dataset.coin === c.code)));
}

function togglePicker(open) {
    const picker = $('donate-coin-picker');
    if (!picker) return;
    const btn = picker.querySelector('.dn-coin-btn');
    const list = picker.querySelector('.dn-coin-list');
    const show = open ?? list.hidden;
    list.hidden = !show;
    btn.setAttribute('aria-expanded', String(show));
    if (show) list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}

function pickCoin(code) {
    const sel = $('donate-coin');
    sel.value = code;
    sel.dispatchEvent(new Event('change'));
    togglePicker(false);
    $('donate-coin-picker').querySelector('.dn-coin-btn').focus();
}

async function loadCoins() {
    const sel = $('donate-coin');
    const picker = $('donate-coin-picker');
    if (!sel || coins) return;
    const btn = picker.querySelector('.dn-coin-btn');
    btn.disabled = true;
    try {
        coins = (await api('/coins')).coins;
        sel.innerHTML = coins
            .map((c) => `<option value="${escapeHtml(c.code)}">${escapeHtml(c.name)}</option>`)
            .join('');
        picker.querySelector('.dn-coin-list').innerHTML = coins
            .map(
                (c) =>
                    `<li role="option" tabindex="-1" class="dn-coin-opt" data-coin="${escapeHtml(c.code)}">${coinLabel(c)}</li>`
            )
            .join('');
        btn.disabled = false;
        renderPicker();
        renderMin();
    } catch (e) {
        coins = null;
        picker.querySelector('.dn-coin-current').textContent = 'Unavailable';
        $('donate-form').querySelector('.dn-error').textContent = e.message;
    }
}

function copyRow(label, value, extra = '') {
    const v = escapeHtml(String(value));
    return `<button type="button" class="dn-row ${extra}" data-copy="${v}" data-label="${escapeHtml(label)}">
        <span class="dn-row-label">${escapeHtml(label)}</span>
        <span class="dn-row-value">${v}</span>
        <span class="dn-row-copy">Copy</span>
    </button>`;
}

function stage(d) {
    if (DONE.includes(d.status)) return 4;
    if (d.status === 'confirming' || d.actuallyPaid > 0) return 2;
    return 1;
}

function headline(d) {
    const code = d.coin.toUpperCase();
    const got = d.actuallyPaid > 0 ? `${fmt(d.actuallyPaid)} ${code}` : '';
    if (DONE.includes(d.status)) {
        return ['done', got ? `Received ${got}` : 'Donation Received', 'Thank You for Supporting Monochrome.'];
    }
    if (d.status === 'expired') return ['dead', 'Payment Expired', 'Nothing Arrived Before the Deadline.'];
    if (DEAD.includes(d.status)) return ['dead', `Payment ${d.status}`, 'Start a New Donation to Try Again.'];
    if (stage(d) === 2) {
        return [
            'progress',
            got ? `${got} Detected` : 'Payment Detected',
            'Waiting for Network Confirmations. You Can Close This Page and Check Back Any Time.',
        ];
    }
    return [
        'waiting',
        'Waiting for Your Payment',
        'This Page Updates Automatically Once the Payment Is Seen on the Network.',
    ];
}

function readHistory() {
    try {
        const list = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
        return Array.isArray(list) ? list.filter((x) => typeof x?.id === 'string') : [];
    } catch {
        return [];
    }
}

function remember(d) {
    const list = readHistory().filter((x) => x.id !== d.id);
    list.unshift({ id: d.id, coin: d.coin, created: d.created });
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 10)));
}

function pill(d) {
    const [kind] = headline(d);
    const label = DONE.includes(d.status)
        ? 'Received'
        : kind === 'dead'
          ? d.status[0].toUpperCase() + d.status.slice(1)
          : stage(d) === 2
            ? 'Confirming'
            : 'Waiting';
    return `<span class="dn-pill ${kind}">${escapeHtml(label)}</span>`;
}

function renderHistory() {
    const box = $('donate-history');
    if (!box) return;
    const rows = readHistory()
        .map((x) => cache.get(x.id))
        .filter(Boolean);
    box.hidden = !rows.length;
    const open = localStorage.getItem(PENDING_KEY);
    box.innerHTML = rows.length
        ? `<h3 class="dn-section-title">Your Donations</h3>${rows
              .map((d) => {
                  const code = d.coin.toUpperCase();
                  const amt = d.actuallyPaid > 0 ? fmt(d.actuallyPaid) : fmt(d.payAmount);
                  const when = new Date(d.created).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                  });
                  return `<button type="button" class="dn-history-row${d.id === open ? ' current' : ''}" data-open="${escapeHtml(d.id)}">
                    ${coinIcon(d.coin)}<span class="dn-history-amt">${escapeHtml(amt)} ${escapeHtml(code)}</span>
                    <span class="dn-history-when">${escapeHtml(when)}</span>
                    ${pill(d)}
                </button>`;
              })
              .join('')}`
        : '';
}

async function loadHistory() {
    const list = readHistory();
    if (!list.length) return renderHistory();
    await Promise.all(
        list.map(async (x) => {
            try {
                cache.set(x.id, await api(`/${encodeURIComponent(x.id)}`));
            } catch (e) {
                if (e.data?.code === 'NOT_FOUND') {
                    localStorage.setItem(HISTORY_KEY, JSON.stringify(readHistory().filter((y) => y.id !== x.id)));
                }
            }
        })
    );
    renderHistory();
}

const REMIND_KEY = 'monochrome-donate-reminder';
const REMIND_PROMPTED_KEY = 'monochrome-donate-reminder-prompted';

function renderPayment(d) {
    const box = $('donate-pay');
    const form = $('donate-form');
    if (!box) return;
    cache.set(d.id, d);
    renderHistory();
    form.hidden = true;
    box.hidden = false;
    const code = d.coin.toUpperCase();
    const [kind, title, sub] = headline(d);
    renderSteps(kind === 'dead' ? 1 : stage(d), kind === 'dead');
    const min = fmt(d.payAmount);
    const live = kind === 'waiting' || kind === 'progress';
    const ends = kind === 'waiting' && d.expires ? new Date(d.expires).getTime() : 0;
    const safeWallet = sanitizeWalletUri(d.walletUri);
    box.innerHTML = `
        <div class="dn-status ${kind}">
            <span class="dn-status-icon"></span>
            <div>
                <div class="dn-status-title">${escapeHtml(title)}</div>
                <div class="dn-status-sub">${escapeHtml(sub)}</div>
            </div>
            ${ends ? '<span class="dn-countdown" data-tooltip="Time Left to Send" aria-label="Time Left to Send"></span>' : ''}
        </div>
        ${
            kind === 'waiting'
                ? `<p class="dn-note">Send at Least <b>${min} ${escapeHtml(code)}</b> to This ${escapeHtml(
                      d.coinName || code
                  )} Address${d.extraId ? ' and Include the Memo' : ''}. Smaller Amounts Cannot Be Processed.</p>
                   ${copyRow('Address', d.payAddress, 'dn-row-strong')}
                   ${d.extraId ? copyRow('Memo / Tag (Required)', d.extraId) : ''}
                   ${copyRow(`Minimum (${code})`, min)}
                   <div class="dn-pay-actions">
                       ${safeWallet ? `<a class="btn-secondary" href="${escapeHtml(safeWallet)}">Open in Wallet</a>` : ''}
                       <button type="button" class="btn-secondary" data-act="back">Cancel</button>
                   </div>
`
                : `${
                      kind === 'done'
                          ? `<div class="dn-after" data-remind-prompt${localStorage.getItem(REMIND_KEY) ? ' hidden' : ''}>
                       <p>Want a Reminder to Donate Again Next Month?</p>
                       <button type="button" class="btn-secondary" data-remind-open="crypto">Remind Me</button>
                   </div>`
                          : ''
                  }<div class="dn-pay-actions">
                       <button type="button" class="${live ? 'btn-secondary' : 'btn-primary'}" data-act="back">${
                           live ? 'New Donation' : 'Donate Again'
                       }</button>
                   </div>`
        }`;
    clearInterval(tickTimer);
    if (ends) {
        const el = box.querySelector('.dn-countdown');
        const tick = () => {
            const left = Math.max(0, Math.floor((ends - Date.now()) / 1000));
            const h = Math.floor(left / 3600);
            const m = Math.floor((left % 3600) / 60);
            const sec = String(left % 60).padStart(2, '0');
            el.textContent = h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
            if (!left || !el.isConnected) clearInterval(tickTimer);
        };
        tick();
        tickTimer = setInterval(tick, 1000);
    }
    if (kind === 'done') {
        void loadDonateGoal();
        promptRemindOnce(d.id);
    }
}

function reset() {
    clearTimeout(pollTimer);
    clearInterval(tickTimer);
    localStorage.removeItem(PENDING_KEY);
    $('donate-pay').hidden = true;
    $('donate-form').hidden = false;
    renderSteps(0);
    renderHistory();
}

async function poll(id) {
    clearTimeout(pollTimer);
    if (localStorage.getItem(PENDING_KEY) !== id) return;
    let d = null;
    try {
        d = await api(`/${encodeURIComponent(id)}`);
        if (localStorage.getItem(PENDING_KEY) !== id) return;
        renderPayment(d);
        if (DONE.includes(d.status) || DEAD.includes(d.status)) return localStorage.removeItem(PENDING_KEY);
    } catch (e) {
        if (e.data?.code === 'NOT_FOUND') return reset();
    }
    if ($('page-donate')?.classList.contains('active')) {
        pollTimer = setTimeout(() => poll(id), d && stage(d) === 2 ? 8000 : 5000);
    }
}

function openPayment(id) {
    selectMethod('crypto');
    localStorage.setItem(PENDING_KEY, id);
    const d = cache.get(id);
    if (d) renderPayment(d);
    void poll(id);
    $('donate-pay')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function submit(e) {
    e.preventDefault();
    const c = selected();
    const err = $('donate-form').querySelector('.dn-error');
    const btn = $('donate-submit');
    err.textContent = '';
    if (!c) return;
    btn.disabled = true;
    btn.textContent = 'Creating Payment…';
    try {
        const d = await api('', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                coin: c.code,
                message: $('donate-message').value,
                discord: $('donate-discord').value,
            }),
        });
        remember(d);
        localStorage.setItem(PENDING_KEY, d.id);
        renderPayment(d);
        pollTimer = setTimeout(() => poll(d.id), 5000);
    } catch (e2) {
        if (e2.data?.min) {
            c.min = e2.data.min;
            renderMin();
        }
        err.textContent = e2.message;
    } finally {
        btn.disabled = false;
        btn.textContent = 'Continue';
    }
}

function remindMethod(method, root = $('donate-remind-form')) {
    root?.querySelectorAll('[data-remind]').forEach((b) => {
        const on = b.dataset.remind === method;
        b.classList.toggle('active', on);
        b.setAttribute('aria-checked', String(on));
    });
}

function toggleRemind(on) {
    const form = $('donate-remind-form');
    if (!form) return;
    form.hidden = !on;
    if (!on) return;
    const active = document.querySelector('.dn-method.active')?.dataset.method;
    if (active) remindMethod(active, form);
    prefill(form);
}

function prefill(form) {
    const contact = form.querySelector('.dn-remind-contact');
    if (!contact.value) contact.value = localStorage.getItem(REMIND_KEY) || $('donate-discord')?.value || '';
    contact.focus();
}

function openRemindModal(method) {
    const modal = $('donate-remind-modal');
    if (!modal) return;
    const form = modal.querySelector('form');
    form.querySelector('.dn-error').textContent = '';
    form.querySelector('.dn-ok').hidden = true;
    remindMethod(method, form);
    modal.classList.add('active');
    prefill(form);
}

function closeRemindModal() {
    $('donate-remind-modal')?.classList.remove('active');
}

function promptRemindOnce(id) {
    if (localStorage.getItem(REMIND_KEY)) return;
    const seen = JSON.parse(localStorage.getItem(REMIND_PROMPTED_KEY) || '[]');
    if (seen.includes(id)) return;
    localStorage.setItem(REMIND_PROMPTED_KEY, JSON.stringify([...seen, id].slice(-50)));
    openRemindModal('crypto');
}

function syncRemindPrompts() {
    const done = !!localStorage.getItem(REMIND_KEY);
    document.querySelectorAll('[data-remind-prompt]').forEach((el) => (el.hidden = done));
}

async function submitRemind(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const err = form.querySelector('.dn-error');
    const ok = form.querySelector('.dn-ok');
    const btn = form.querySelector('.dn-remind-submit');
    const contact = form.querySelector('.dn-remind-contact').value.trim();
    err.textContent = '';
    ok.hidden = true;
    if (!contact) {
        err.textContent = 'Enter Your Discord Username, User ID, or Email.';
        return;
    }
    btn.disabled = true;
    btn.textContent = 'Setting Reminder…';
    try {
        const d = await api('/remind', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                contact,
                method: form.querySelector('[data-remind].active')?.dataset.remind || 'crypto',
            }),
        });
        localStorage.setItem(REMIND_KEY, contact);
        ok.textContent =
            d.channel === 'discord'
                ? `Reminder Set. We Sent ${d.name} a DM. Use Its Unsubscribe Button to Stop Anytime.`
                : `Reminder Set for ${d.name}. Every Email Has an Unsubscribe Link.`;
        ok.hidden = false;
        syncRemindPrompts();
        if (form.closest('#donate-remind-modal')) setTimeout(closeRemindModal, 2500);
    } catch (e2) {
        err.textContent = e2.message;
    } finally {
        btn.disabled = false;
        btn.textContent = 'Set Reminder';
    }
}

export function selectMethod(method) {
    const page = $('page-donate');
    if (!page) return;
    page.querySelectorAll('.dn-method').forEach((b) => {
        const on = b.dataset.method === method;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', String(on));
    });
    page.querySelectorAll('.dn-panel').forEach((p) => p.classList.toggle('active', p.dataset.panel === method));
    const path = method === 'card' ? '/donate/card' : '/donate';
    if (location.pathname.startsWith('/donate') && location.pathname !== path) {
        history.replaceState(history.state, '', path);
    }
}

function bind() {
    const page = $('page-donate');
    if (bound || !page) return;
    bound = true;
    $('donate-form')?.addEventListener('submit', submit);
    document.querySelectorAll('.dn-remind-form').forEach((f) => f.addEventListener('submit', submitRemind));
    const modal = $('donate-remind-modal');
    modal?.addEventListener('click', (e) => {
        const seg = e.target.closest('[data-remind]');
        if (seg) return remindMethod(seg.dataset.remind, modal);
        if (e.target.closest('[data-remind-close]') || e.target.classList.contains('modal-overlay')) closeRemindModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal?.classList.contains('active')) closeRemindModal();
    });
    $('donate-remind')?.addEventListener('change', (e) => toggleRemind(e.target.checked));
    if ($('donate-remind')?.checked) $('donate-remind-form').hidden = false;
    $('donate-coin')?.addEventListener('change', () => {
        renderPicker();
        renderMin();
    });
    document.addEventListener('click', (e) => {
        if (!e.target.closest('#donate-coin-picker')) togglePicker(false);
    });
    $('donate-coin-picker')?.addEventListener('keydown', (e) => {
        const opts = [...e.currentTarget.querySelectorAll('[data-coin]')];
        const list = e.currentTarget.querySelector('.dn-coin-list');
        if (e.key === 'Escape') return togglePicker(false);
        if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) return;
        e.preventDefault();
        if (list.hidden) {
            togglePicker(true);
            opts.find((o) => o.getAttribute('aria-selected') === 'true')?.focus();
            return;
        }
        const at = opts.indexOf(document.activeElement);
        if (e.key === 'Enter' || e.key === ' ') return at >= 0 && pickCoin(opts[at].dataset.coin);
        opts[Math.max(0, Math.min(opts.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
    });
    page.addEventListener('click', async (e) => {
        if (e.target.closest('.dn-coin-btn')) return togglePicker();
        const opt = e.target.closest('[data-coin]');
        if (opt) return pickCoin(opt.dataset.coin);
        const method = e.target.closest('.dn-method');
        if (method) return selectMethod(method.dataset.method);
        const remind = e.target.closest('[data-remind]');
        if (remind) return remindMethod(remind.dataset.remind);
        const prompt = e.target.closest('[data-remind-open]');
        if (prompt) return openRemindModal(prompt.dataset.remindOpen);
        const gift = e.target.closest('[data-gift]');
        if (gift) {
            page.querySelectorAll('[data-gift]').forEach((b) => b.classList.toggle('active', b === gift));
            page.querySelectorAll('[data-guide]').forEach((g) =>
                g.classList.toggle('active', g.dataset.guide === gift.dataset.gift)
            );
            return;
        }
        const hist = e.target.closest('[data-open]');
        if (hist) return openPayment(hist.dataset.open);
        if (e.target.closest('[data-act="back"]')) return reset();
        const row = e.target.closest('[data-copy]');
        if (!row) return;
        if (await copyText(row.dataset.copy)) {
            row.classList.add('copied');
            setTimeout(() => row.classList.remove('copied'), 1200);
            showNotification(`${row.dataset.label} Copied`);
        } else {
            showNotification('Could Not Copy Text', 'error');
        }
    });
}

export function setupDonatePage(method) {
    bind();
    syncRemindPrompts();
    void loadDonateGoal();
    void loadCoins();
    void loadHistory();
    const pending = localStorage.getItem(PENDING_KEY);
    selectMethod(method || (location.pathname === '/donate/card' ? 'card' : 'crypto'));
    if (pending) void poll(pending);
    else if ($('donate-pay')?.hidden !== false) renderSteps(0);
}
