import { AUTH_BASE_URL } from './accounts/config.js';
import { showNotification } from './downloads.js';
import { escapeHtml } from './utils.js';

const API = `${AUTH_BASE_URL}/api/donations`;
const PENDING_KEY = 'monochrome-pending-donation';
const HISTORY_KEY = 'monochrome-donations';
const DONE = ['confirmed', 'sending', 'finished', 'partially_paid'];
const DEAD = ['failed', 'refunded', 'expired'];

let coins = null;
let pollTimer = null;
let bound = false;

const $ = (id) => document.getElementById(id);

const fmt = (n) => {
    const s = Number(n).toFixed(8);
    return s.replace(/\.?0+$/, '');
};

const usd = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

async function api(path = '', init) {
    const res = await fetch(`${API}${path}`, init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.message || 'Something went wrong. Try again.'), { data });
    return data;
}

export async function loadDonateGoal() {
    try {
        const g = await api('/goal');
        const pct = Math.max(0, Math.min(100, Number(g.percent) || 0));
        const set = (id, fn) => {
            const el = $(id);
            if (el) fn(el);
        };
        set('donate-goal-percent', (el) => (el.textContent = `${pct.toFixed(1)}%`));
        set('donate-goal-progress', (el) => (el.style.width = `${pct}%`));
        set('donate-goal-raised', (el) => (el.textContent = `${usd(g.raised)} raised`));
        set('donate-goal-target', (el) => (el.textContent = `of ${usd(g.goal)} goal`));
        set('sidebar-donate-goal-text', (el) => (el.textContent = `${pct.toFixed(0)}%`));
        set('sidebar-donate-goal-progress', (el) => (el.style.width = `${pct}%`));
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
                ? `<span class="donate-supporters-label">Thanks to</span> ${people
                      .map(
                          (p) =>
                              `<span class="donate-supporter">${
                                  p.avatar
                                      ? `<img class="donate-supporter-avatar" src="${escapeHtml(p.avatar)}" alt="" loading="lazy" />`
                                      : ''
                              }${escapeHtml(p.name)}</span>`
                      )
                      .join('')}`
                : '';
        });
    } catch {
        return;
    }
}

function selected() {
    return coins?.find((c) => c.code === $('donate-coin')?.value);
}

function renderMin() {
    const c = selected();
    const hint = $('donate-min');
    if (!c || !hint) return;
    hint.innerHTML = `Minimum <b>${fmt(c.min)} ${escapeHtml(c.code.toUpperCase())}</b>${
        c.minUsd ? ` <span class="donate-min-usd">≈ ${usd(c.minUsd)}</span>` : ''
    }. Send this or more; less can't be received.`;
}

async function loadCoins() {
    const sel = $('donate-coin');
    const form = $('donate-form');
    if (!sel || coins) return;
    sel.disabled = true;
    sel.innerHTML = '<option>Loading coins…</option>';
    try {
        coins = (await api('/coins')).coins;
        sel.innerHTML = coins
            .map((c) => `<option value="${c.code}">${escapeHtml(c.name)} (${c.code.toUpperCase()})</option>`)
            .join('');
        sel.disabled = false;
        renderMin();
    } catch (e) {
        sel.innerHTML = '<option>Unavailable</option>';
        form.querySelector('.donate-form-error').textContent = e.message;
    }
}

function copyRow(label, value) {
    return `<button type="button" class="donate-pay-row" data-copy="${escapeHtml(String(value))}" data-label="${escapeHtml(label)}">
        <span class="donate-pay-row-label">${escapeHtml(label)}</span>
        <span class="donate-pay-row-value">${escapeHtml(String(value))}</span>
        <span class="donate-pay-row-copy">Copy</span>
    </button>`;
}

const STEPS = ['Waiting for payment', 'Seen on the network', 'Confirmed'];

function stage(d) {
    if (DONE.includes(d.status)) return 3;
    if (d.status === 'confirming' || d.actuallyPaid > 0) return 1;
    return 0;
}

function headline(d) {
    const code = d.coin.toUpperCase();
    const got = d.actuallyPaid > 0 ? `${fmt(d.actuallyPaid)} ${code}` : '';
    if (DONE.includes(d.status)) return ['done', got ? `Received ${got}, thank you! 💖` : 'Completed, thank you! 💖'];
    if (d.status === 'expired') return ['dead', 'This payment expired before anything arrived.'];
    if (DEAD.includes(d.status)) return ['dead', `Payment ${d.status}.`];
    if (stage(d) === 1)
        return [
            'progress',
            got
                ? `Got it! ${got} is on its way, waiting for confirmations…`
                : 'Payment seen, waiting for confirmations…',
        ];
    return ['waiting', 'Waiting for your payment…'];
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

const cache = new Map();

function pill(d) {
    const [kind] = headline(d);
    const label = DONE.includes(d.status)
        ? 'Completed'
        : kind === 'dead'
          ? d.status[0].toUpperCase() + d.status.slice(1)
          : stage(d) === 1
            ? 'Confirming'
            : 'Waiting';
    return `<span class="donate-pill ${kind}">${label}</span>`;
}

function renderHistory() {
    const box = $('donate-history');
    if (!box) return;
    const rows = readHistory()
        .map((x) => cache.get(x.id))
        .filter(Boolean);
    box.hidden = !rows.length;
    box.innerHTML = rows.length
        ? `<h4>Your donations</h4>${rows
              .map((d) => {
                  const code = d.coin.toUpperCase();
                  const amt = d.actuallyPaid > 0 ? fmt(d.actuallyPaid) : `≥ ${fmt(d.payAmount)}`;
                  const when = new Date(d.created).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                  });
                  return `<button type="button" class="donate-history-row" data-open="${escapeHtml(d.id)}">
                    <span class="donate-history-main">${escapeHtml(amt)} ${escapeHtml(code)}</span>
                    <span class="donate-history-when">${escapeHtml(when)}</span>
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
                if (e.data?.code === 'NOT_FOUND')
                    localStorage.setItem(HISTORY_KEY, JSON.stringify(readHistory().filter((y) => y.id !== x.id)));
            }
        })
    );
    renderHistory();
}

function renderPayment(d) {
    const box = $('donate-pay');
    const form = $('donate-form');
    if (!box) return;
    cache.set(d.id, d);
    renderHistory();
    form.hidden = true;
    box.hidden = false;
    const code = d.coin.toUpperCase();
    const [kind, text] = headline(d);
    const step = stage(d);
    const min = fmt(d.payAmount);
    const live = kind === 'waiting' || kind === 'progress';
    box.innerHTML = `
        <div class="donate-pay-status ${kind}">${escapeHtml(text)}</div>
        ${
            kind === 'dead'
                ? ''
                : `<ol class="donate-steps">${STEPS.map(
                      (s, i) =>
                          `<li class="${i < step ? 'done' : i === step ? 'active' : ''}"><span class="donate-step-dot"></span>${s}</li>`
                  ).join('')}</ol>`
        }
        ${
            kind === 'waiting'
                ? `<p class="donate-pay-hint">Send <b>${min} ${escapeHtml(code)} or more</b> to the address below${
                      d.extraId ? ' and include the memo' : ''
                  }. Whatever you send is counted as your donation, and this page updates the moment it shows up.</p>
                   ${copyRow(`${d.coinName || code} address`, d.payAddress)}
                   ${d.extraId ? copyRow('Memo / tag (required)', d.extraId) : ''}
                   ${copyRow('Minimum', min)}
                   ${d.walletUri ? `<a class="btn-secondary donate-pay-wallet" href="${escapeHtml(d.walletUri)}">Open in wallet</a>` : ''}
                   ${d.expires ? `<p class="donate-pay-expiry">Send before ${new Date(d.expires).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</p>` : ''}`
                : kind === 'progress'
                  ? `<p class="donate-pay-hint">You can close this page. Your donation is saved in this browser, so come back any time to check on it.</p>`
                  : ''
        }
        <button type="button" class="btn-secondary donate-pay-new" id="donate-pay-new">${
            live ? 'Back' : 'Donate again'
        }</button>`;
    $('donate-pay-new').onclick = reset;
    if (kind === 'done') void loadDonateGoal();
}

function reset() {
    clearTimeout(pollTimer);
    localStorage.removeItem(PENDING_KEY);
    $('donate-pay').hidden = true;
    $('donate-form').hidden = false;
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
        pollTimer = setTimeout(() => poll(id), d && stage(d) === 1 ? 8000 : 5000);
    }
}

function open(id) {
    localStorage.setItem(PENDING_KEY, id);
    const d = cache.get(id);
    if (d) renderPayment(d);
    void poll(id);
}

async function submit(e) {
    e.preventDefault();
    const c = selected();
    const err = $('donate-form').querySelector('.donate-form-error');
    const btn = $('donate-submit');
    err.textContent = '';
    if (!c) return;
    btn.disabled = true;
    btn.textContent = 'Creating payment…';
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

export function openCryptoDonate() {
    $('donate-crypto-section').hidden = false;
    void loadCoins();
    void loadHistory();
    const pending = localStorage.getItem(PENDING_KEY);
    if (pending) void poll(pending);
}

export function setupDonatePage() {
    void loadDonateGoal();
    if (localStorage.getItem(PENDING_KEY) || readHistory().length) openCryptoDonate();
    if (bound) return;
    bound = true;
    $('donate-form')?.addEventListener('submit', submit);
    $('donate-coin')?.addEventListener('change', renderMin);
    $('donate-history')?.addEventListener('click', (e) => {
        const row = e.target.closest('[data-open]');
        if (row) open(row.dataset.open);
    });
    $('donate-pay')?.addEventListener('click', async (e) => {
        const row = e.target.closest('[data-copy]');
        if (!row) return;
        try {
            await navigator.clipboard.writeText(row.dataset.copy);
            showNotification(`${row.dataset.label} copied`);
        } catch {
            showNotification('Failed to copy');
        }
    });
}
