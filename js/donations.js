import { AUTH_BASE_URL } from './accounts/config.js';
import { showNotification } from './downloads.js';
import { escapeHtml } from './utils.js';

const API = `${AUTH_BASE_URL}/api/donations`;
const PENDING_KEY = 'monochrome-pending-donation';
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
            const names = [...new Set((g.supporters || []).map((s) => s.name))];
            el.hidden = !names.length;
            el.innerHTML = names.length
                ? `<span class="donate-supporters-label">Thanks to</span> ${names
                      .map((n) => `<span class="donate-supporter">${escapeHtml(n)}</span>`)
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
    const unit = $('donate-amount-unit');
    if (!c || !hint) return;
    unit.textContent = c.code.toUpperCase();
    hint.innerHTML = `Minimum <button type="button" class="donate-min-use" id="donate-min-use">${fmt(c.min)} ${escapeHtml(
        c.code.toUpperCase()
    )}</button>${c.minUsd ? ` <span class="donate-min-usd">≈ ${usd(c.minUsd)}</span>` : ''}. Less than this can't be received.`;
    $('donate-min-use').onclick = () => {
        $('donate-amount').value = fmt(c.min);
        renderAmount();
    };
    renderAmount();
}

function renderAmount() {
    const c = selected();
    const input = $('donate-amount');
    const est = $('donate-amount-usd');
    if (!c || !input || !est) return;
    const v = parseFloat(input.value);
    const low = Number.isFinite(v) && v > 0 && v < c.min;
    input.classList.toggle('invalid', low);
    $('donate-min').classList.toggle('warn', low);
    est.textContent = Number.isFinite(v) && v > 0 && c.usd ? `≈ ${usd(v * c.usd)}` : '';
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

function statusText(d) {
    if (DONE.includes(d.status)) return ['done', 'Completed — thank you! 💖'];
    if (d.status === 'confirming') return ['progress', 'Payment seen, waiting for confirmations…'];
    if (d.status === 'expired') return ['dead', 'This payment expired. Start a new one if you still want to donate.'];
    if (DEAD.includes(d.status)) return ['dead', `Payment ${d.status}.`];
    return ['waiting', 'Waiting for your payment…'];
}

function renderPayment(d) {
    const box = $('donate-pay');
    const form = $('donate-form');
    if (!box) return;
    form.hidden = true;
    box.hidden = false;
    const code = d.coin.toUpperCase();
    const [kind, text] = statusText(d);
    const amount = fmt(d.payAmount);
    box.innerHTML = `
        <div class="donate-pay-status ${kind}">${escapeHtml(text)}</div>
        ${
            kind === 'waiting' || kind === 'progress'
                ? `<p class="donate-pay-hint">Send exactly <b>${amount} ${escapeHtml(code)}</b> to the address below${
                      d.extraId ? ' and include the memo' : ''
                  }. This page updates on its own once it lands.</p>
                   ${copyRow('Amount', amount)}
                   ${copyRow(`${d.coinName || code} address`, d.payAddress)}
                   ${d.extraId ? copyRow('Memo / tag (required)', d.extraId) : ''}
                   ${d.walletUri ? `<a class="btn-secondary donate-pay-wallet" href="${escapeHtml(d.walletUri)}">Open in wallet</a>` : ''}
                   ${d.expires ? `<p class="donate-pay-expiry">Send before ${new Date(d.expires).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</p>` : ''}`
                : ''
        }
        <button type="button" class="btn-secondary donate-pay-new" id="donate-pay-new">${
            kind === 'done' ? 'Donate again' : kind === 'dead' ? 'Start over' : 'Cancel'
        }</button>`;
    $('donate-pay-new').onclick = reset;
    if (kind === 'done') {
        localStorage.removeItem(PENDING_KEY);
        void loadDonateGoal();
    } else if (kind === 'dead') {
        localStorage.removeItem(PENDING_KEY);
    }
}

function reset() {
    clearTimeout(pollTimer);
    localStorage.removeItem(PENDING_KEY);
    $('donate-pay').hidden = true;
    $('donate-form').hidden = false;
}

async function poll(id) {
    clearTimeout(pollTimer);
    if (localStorage.getItem(PENDING_KEY) !== id) return;
    try {
        const d = await api(`/${encodeURIComponent(id)}`);
        if (localStorage.getItem(PENDING_KEY) !== id) return;
        renderPayment(d);
        if (DONE.includes(d.status) || DEAD.includes(d.status)) return;
    } catch (e) {
        if (e.data?.code === 'NOT_FOUND') return reset();
    }
    if (document.getElementById('page-donate')?.classList.contains('active')) {
        pollTimer = setTimeout(() => poll(id), 10000);
    }
}

async function submit(e) {
    e.preventDefault();
    const c = selected();
    const err = $('donate-form').querySelector('.donate-form-error');
    const btn = $('donate-submit');
    const amount = parseFloat($('donate-amount').value);
    err.textContent = '';
    if (!c) return;
    if (!Number.isFinite(amount) || amount <= 0) {
        err.textContent = 'Enter an amount.';
        return;
    }
    if (amount < c.min) {
        err.textContent = `The minimum for ${c.name} is ${fmt(c.min)} ${c.code.toUpperCase()}.`;
        return;
    }
    btn.disabled = true;
    btn.textContent = 'Creating payment…';
    try {
        const d = await api('', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                coin: c.code,
                amount,
                message: $('donate-message').value,
                discord: $('donate-discord').value,
            }),
        });
        localStorage.setItem(PENDING_KEY, d.id);
        renderPayment(d);
        pollTimer = setTimeout(() => poll(d.id), 10000);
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
    $('donate-actions').hidden = true;
    $('donate-crypto-section').hidden = false;
    void loadCoins();
    const pending = localStorage.getItem(PENDING_KEY);
    if (pending) void poll(pending);
}

export function setupDonatePage() {
    void loadDonateGoal();
    if (localStorage.getItem(PENDING_KEY)) openCryptoDonate();
    if (bound) return;
    bound = true;
    $('donate-form')?.addEventListener('submit', submit);
    $('donate-coin')?.addEventListener('change', renderMin);
    $('donate-amount')?.addEventListener('input', renderAmount);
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
