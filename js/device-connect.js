import { AUTH_BASE_URL } from './accounts/config.js';
import { authManager, getAuthToken } from './accounts/auth.js';
import { syncManager } from './accounts/pocketbase.js';
import { Player } from './player.js';
import { showNotification } from './notifications.js';
import { escapeHtml } from './text.js';
import { getTrackArtists } from './trackMetadata.js';
import { isLegacyCover, legacyCoverUrl } from './covers.js';
import { sanitizeHttpUrl } from './security.js';

const ENABLED_KEY = 'connect-enabled';
const DEVICE_KEY = 'connect-device-id';
const NAME_KEY = 'connect-device-name';
const HEARTBEAT_MS = 10000;
const QUEUE_WINDOW = 100;

export const connectSettings = {
    isEnabled: () => localStorage.getItem(ENABLED_KEY) !== 'false',
    setEnabled: (on) => localStorage.setItem(ENABLED_KEY, on ? 'true' : 'false'),
};

function deviceId() {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
        id = `web_${crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)}`;
        localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
}

export function defaultDeviceName(ua = navigator.userAgent) {
    const os = /iPhone/.test(ua)
        ? 'iPhone'
        : /iPad/.test(ua)
          ? 'iPad'
          : /Android/.test(ua)
            ? 'Android'
            : /Mac OS X/.test(ua)
              ? 'Mac'
              : /Windows/.test(ua)
                ? 'Windows'
                : /Linux/.test(ua)
                  ? 'Linux'
                  : 'Device';
    if (window.__TAURI__ || window.electron || /Electron|Tauri/.test(ua)) return `Desktop App on ${os}`;
    const browser = /Edg\//.test(ua)
        ? 'Edge'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Chrome\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : 'Browser';
    return `${browser} on ${os}`;
}

function deviceKind(ua = navigator.userAgent) {
    if (/iPhone|Android.*Mobile/.test(ua)) return 'phone';
    if (/iPad|Android/.test(ua)) return 'tablet';
    return 'computer';
}

function socketUrl() {
    const url = new URL(AUTH_BASE_URL);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.pathname = '/api/connect/ws';
    url.search = '';
    url.hash = '';
    return url.toString();
}

function coverOf(track) {
    const cover = track?.album?.cover || track?.cover || track?.image || track?.artwork;
    if (!cover) return '/images/cover_placeholder.svg';
    if (isLegacyCover(cover)) return legacyCoverUrl(cover, '160');
    return sanitizeHttpUrl(cover) || '/images/cover_placeholder.svg';
}

export class DeviceConnect {
    constructor({
        getPlayer = () => Player.instance,
        minifyTrack = (t) => syncManager._minifyItem('track', t),
        notify = showNotification,
    } = {}) {
        this._getPlayer = getPlayer;
        this._minifyTrack = minifyTrack;
        this._notify = notify;
        this.ws = null;
        this.id = deviceId();
        this.devices = [];
        this.active = null;
        this.remote = null;
        this.remoteAt = 0;
        this.skew = 0;
        this.applying = false;
        this.retry = 0;
        this.timer = null;
        this.heartbeat = null;
        this.user = null;
        this.wired = false;
    }

    get name() {
        return localStorage.getItem(NAME_KEY) || defaultDeviceName();
    }

    get isActive() {
        return this.active === this.id;
    }

    get remoteDevice() {
        return this.active && !this.isActive ? this.devices.find((d) => d.id === this.active) : null;
    }

    init() {
        this.wirePlayer();
        this.wireUi();
        authManager.onAuthStateChanged((user) => {
            this.user = user;
            this.sync();
        });
        window.addEventListener('online', () => this.sync());
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') this.sync();
        });
    }

    rename(name) {
        const value = String(name || '')
            .trim()
            .slice(0, 64);
        if (value) localStorage.setItem(NAME_KEY, value);
        else localStorage.removeItem(NAME_KEY);
        this.send('rename', { name: this.name });
    }

    setEnabled(on) {
        connectSettings.setEnabled(on);
        this.sync();
    }

    sync() {
        const want = !!this.user && connectSettings.isEnabled();
        if (want && !this.ws) this.open();
        if (!want && this.ws) this.close();
        this.render();
    }

    open() {
        clearTimeout(this.timer);
        let ws;
        try {
            ws = new WebSocket(socketUrl());
        } catch {
            return this.schedule();
        }
        this.ws = ws;
        ws.onopen = () => {
            this.retry = 0;
            const token = getAuthToken();
            if (token) this.send('auth', { token });
            this.send('hello', { deviceId: this.id, name: this.name, kind: deviceKind() });
        };
        ws.onmessage = (e) => {
            let msg;
            try {
                msg = JSON.parse(e.data);
            } catch {
                return;
            }
            this.receive(msg);
        };
        ws.onclose = () => {
            if (this.ws !== ws) return;
            this.ws = null;
            this.devices = [];
            this.active = null;
            this.remote = null;
            clearInterval(this.heartbeat);
            this.render();
            this.schedule();
        };
        ws.onerror = () => {};
    }

    schedule() {
        if (!this.user || !connectSettings.isEnabled()) return;
        clearTimeout(this.timer);
        const delay = Math.min(30000, 1000 * 2 ** this.retry++) + Math.random() * 500;
        this.timer = setTimeout(() => this.sync(), delay);
    }

    close() {
        clearTimeout(this.timer);
        clearInterval(this.heartbeat);
        const ws = this.ws;
        this.ws = null;
        this.devices = [];
        this.active = null;
        this.remote = null;
        try {
            ws?.close();
        } catch {}
    }

    send(type, payload = {}) {
        if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type, payload }));
    }

    receive(msg) {
        if (Number.isFinite(msg.serverTime)) this.skew = Date.now() - msg.serverTime;
        switch (msg.type) {
            case 'welcome':
            case 'state':
                if (msg.devices) this.devices = msg.devices;
                this.active = msg.active || null;
                if (!this.isActive) {
                    this.remote = msg.state || null;
                    this.remoteAt = Date.now();
                }
                this.startHeartbeat();
                break;
            case 'devices':
                this.devices = msg.devices || [];
                this.active = this.devices.find((d) => d.active)?.id || null;
                break;
            case 'release':
                void this.release(msg.by);
                break;
            case 'takeover':
                void this.takeover(msg.state || {}, msg.play !== false);
                break;
            case 'command':
                void this.command(msg.action, msg.value);
                break;
            case 'error':
                if (msg.error === 'unauthorized') this.close();
                break;
        }
        this.render();
    }

    snapshot() {
        const player = this._getPlayer();
        const el = player.activeElement;
        const queue = player.getCurrentQueue?.() || player.queue || [];
        const index = Math.max(0, player.currentQueueIndex);
        const start = Math.max(0, index - Math.floor(QUEUE_WINDOW / 2));
        const mini = (track) => (track ? this._minifyTrack(track) : null);
        return {
            track: mini(player.currentTrack),
            queue: queue.slice(start, start + QUEUE_WINDOW).map(mini),
            index: index - start,
            position: el?.currentTime || 0,
            duration: Number.isFinite(el?.duration) ? el.duration : 0,
            playing: !!(player.currentTrack && el && !el.paused),
            volume: el?.volume ?? 1,
            shuffle: !!player.shuffleActive,
            repeat: player.repeatMode || 0,
        };
    }

    report(claim = false) {
        if (!this.ws || this.applying) return;
        if (!claim && !this.isActive) return;
        if (!this._getPlayer()?.currentTrack) return;
        this.send('state', { claim, state: this.snapshot() });
        if (claim) this.active = this.id;
    }

    startHeartbeat() {
        clearInterval(this.heartbeat);
        this.heartbeat = setInterval(() => {
            const el = this._getPlayer()?.activeElement;
            if (this.isActive && el && !el.paused) this.report();
        }, HEARTBEAT_MS);
    }

    wirePlayer() {
        if (this.wired) return;
        this.wired = true;
        const player = this._getPlayer();
        const els = [player.audio, player.video].filter(Boolean);
        for (const el of els) {
            el.addEventListener('play', () => {
                if (el !== player.activeElement || this.applying) return;
                this.report(!this.isActive);
            });
            el.addEventListener('pause', () => el === player.activeElement && this.report());
            el.addEventListener('seeked', () => el === player.activeElement && this.report());
            el.addEventListener('loadedmetadata', () => el === player.activeElement && this.report());
            el.addEventListener('volumechange', () => el === player.activeElement && this.report());
        }
    }

    async withApplying(fn) {
        this.applying = true;
        try {
            await fn();
        } catch (error) {
            console.error('[connect]', error);
        } finally {
            setTimeout(() => {
                this.applying = false;
            }, 300);
        }
    }

    async release(by) {
        const player = this._getPlayer();
        const el = player.activeElement;
        if (this.active === this.id) this.active = by || null;
        if (el && !el.paused) {
            await this.withApplying(async () => el.pause());
            const target = this.devices.find((d) => d.id === by);
            this._notify(`Playback Moved to ${target?.name || 'Another Device'}`);
        }
    }

    async takeover(state, play) {
        const player = this._getPlayer();
        this.active = this.id;
        this.remote = null;
        if (!state.track) return;
        await this.withApplying(async () => {
            const clean = (track) => {
                if (!track) return track;
                const copy = { ...track };
                delete copy.audioUrl;
                delete copy.streamUrl;
                delete copy.remoteUrl;
                return copy;
            };
            const queue = (state.queue?.length ? state.queue : [state.track]).map(clean).filter(Boolean);
            let index = Math.min(Math.max(0, state.index || 0), queue.length - 1);
            if (String(queue[index]?.id) !== String(state.track.id)) {
                const found = queue.findIndex((t) => String(t.id) === String(state.track.id));
                index = found >= 0 ? found : 0;
                if (found < 0) queue.splice(0, 0, clean(state.track));
            }
            await player.setQueue(queue, index);
            await player.playTrackFromQueue(state.position || 0);
            if (!play) player.activeElement.pause();
        });
        this.report();
    }

    async command(action, value) {
        const player = this._getPlayer();
        const el = player.activeElement;
        if (!el) return;
        await this.withApplying(async () => {
            switch (action) {
                case 'play':
                    await player.safePlay(el);
                    break;
                case 'pause':
                    el.pause();
                    break;
                case 'toggle':
                    if (el.paused) await player.safePlay(el);
                    else el.pause();
                    break;
                case 'next':
                    await player.playNext();
                    break;
                case 'previous':
                    await player.playPrev();
                    break;
                case 'seek':
                    if (Number.isFinite(Number(value))) await player.seekTo(Number(value));
                    break;
                case 'volume':
                    if (Number.isFinite(Number(value))) player.setVolume(Math.min(1, Math.max(0, Number(value))));
                    break;
            }
        });
        this.report();
    }

    remoteCommand(action, value) {
        const target = this.remoteDevice;
        if (!target) return;
        this.send('command', { target: target.id, action, value });
        if (this.remote && (action === 'toggle' || action === 'play' || action === 'pause')) {
            const playing = action === 'toggle' ? !this.remote.playing : action === 'play';
            this.remote = { ...this.remote, position: this.remotePosition(), playing, updatedAt: 0 };
            this.remoteAt = Date.now();
            this.render();
        }
    }

    remotePosition() {
        const remote = this.remote;
        if (!remote) return 0;
        const base = remote.position || 0;
        if (!remote.playing) return base;
        const since = remote.updatedAt ? Date.now() - this.skew - remote.updatedAt : Date.now() - this.remoteAt;
        return base + Math.max(0, since) / 1000;
    }

    transfer(to) {
        if (to === this.id && this.isActive) return;
        if (!this.active) {
            if (to === this.id) return;
            const el = this._getPlayer()?.activeElement;
            this.send('state', { claim: true, state: { ...this.snapshot(), playing: !!(el && !el.paused) } });
        }
        this.send('transfer', { to, play: true });
    }

    wireUi() {
        const row = document.querySelector('.now-playing-bar .player-actions');
        if (!row || document.getElementById('connect-btn')) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'connect-btn';
        btn.className = 'btn-icon connect-btn';
        btn.dataset.tooltip = 'Connect to a Device';
        btn.setAttribute('aria-label', 'Connect to a Device');
        btn.innerHTML = ICON_SPEAKER;
        btn.style.display = 'none';
        row.insertBefore(btn, document.getElementById('queue-btn'));

        const pop = document.createElement('div');
        pop.id = 'connect-popover';
        pop.className = 'connect-popover';
        pop.hidden = true;
        document.body.appendChild(pop);

        const banner = document.createElement('div');
        banner.id = 'connect-banner';
        banner.className = 'connect-banner';
        banner.hidden = true;
        document.querySelector('.now-playing-bar')?.prepend(banner);

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            pop.hidden = !pop.hidden;
            if (!pop.hidden) this.placePopover();
            this.render();
        });
        document.addEventListener('click', (e) => {
            if (!pop.hidden && !pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
                pop.hidden = true;
            }
        });
        pop.addEventListener('click', (e) => {
            const t = e.target.closest('[data-connect]');
            if (!t) return;
            const action = t.dataset.connect;
            if (action === 'device') this.transfer(t.dataset.id);
            else if (action === 'here') this.transfer(this.id);
            else this.remoteCommand(action);
        });
        banner.addEventListener('click', () => {
            pop.hidden = false;
            this.placePopover();
            this.render();
        });
        window.addEventListener('resize', () => !pop.hidden && this.placePopover());
        document.addEventListener(
            'click',
            (e) => {
                if (!this.remoteDevice) return;
                const b = e.target.closest?.('.now-playing-bar .play-pause-btn, #next-btn, #prev-btn');
                if (!b) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                this.remoteCommand(b.id === 'next-btn' ? 'next' : b.id === 'prev-btn' ? 'previous' : 'toggle');
            },
            true
        );
        setInterval(() => {
            if (this.remote?.playing && !pop.hidden) this.renderProgress();
        }, 1000);
    }

    placePopover() {
        const btn = document.getElementById('connect-btn');
        const pop = document.getElementById('connect-popover');
        if (!btn || !pop) return;
        const r = btn.getBoundingClientRect();
        const w = Math.min(320, window.innerWidth - 16);
        pop.style.width = `${w}px`;
        pop.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`;
        pop.style.bottom = `${Math.max(8, window.innerHeight - r.top + 8)}px`;
    }

    renderProgress() {
        const bar = document.querySelector('#connect-popover .connect-remote-fill');
        const d = this.remote?.duration || this.remote?.track?.duration || 0;
        if (bar && d) bar.style.width = `${Math.min(100, (this.remotePosition() / d) * 100)}%`;
    }

    render() {
        const btn = document.getElementById('connect-btn');
        const pop = document.getElementById('connect-popover');
        const banner = document.getElementById('connect-banner');
        if (!btn || !pop || !banner) return;
        const on = !!this.ws && this.devices.length > 0;
        btn.style.display = on ? '' : 'none';
        if (!on) pop.hidden = true;
        const remote = this.remoteDevice;
        btn.classList.toggle('active', !!remote);
        document.body.classList.toggle('connect-remote', !!remote);

        banner.hidden = !remote;
        if (remote) {
            const t = this.remote?.track;
            banner.innerHTML = `${ICON_SPEAKER}<span>${t ? `${escapeHtml(t.title || '')} · ` : ''}Playing on ${escapeHtml(remote.name)}</span>`;
        }
        if (pop.hidden) return;

        const others = this.devices.filter((d) => d.id !== this.id);
        const rows = [{ id: this.id, name: `${this.name} (This Device)`, kind: deviceKind() }, ...others]
            .map((d) => {
                const isActive = d.id === this.active || (d.id === this.id && !this.active);
                return `<button type="button" class="connect-device${isActive ? ' current' : ''}" data-connect="device" data-id="${escapeHtml(d.id)}">
                    ${KIND_ICON[d.kind] || ICON_SPEAKER}<span class="connect-device-name">${escapeHtml(d.name)}</span>${isActive && this.active ? '<span class="connect-live">Playing</span>' : ''}
                </button>`;
            })
            .join('');

        let now = '';
        if (remote && this.remote?.track) {
            const t = this.remote.track;
            const toggleLabel = this.remote.playing ? 'Pause' : 'Play';
            now = `<div class="connect-remote">
                <img src="${escapeHtml(coverOf(t))}" alt="" referrerpolicy="no-referrer" />
                <div class="connect-remote-info">
                    <div class="connect-remote-title">${escapeHtml(t.title || '')}</div>
                    <div class="connect-remote-artist">${escapeHtml(getTrackArtists(t))}</div>
                    <div class="connect-remote-bar"><div class="connect-remote-fill"></div></div>
                </div>
            </div>
            <div class="connect-controls">
                <button type="button" data-connect="previous" aria-label="Previous" data-tooltip="Previous">${ICON_PREV}</button>
                <button type="button" data-connect="toggle" aria-label="${toggleLabel}" data-tooltip="${toggleLabel}">${this.remote.playing ? ICON_PAUSE : ICON_PLAY}</button>
                <button type="button" data-connect="next" aria-label="Next" data-tooltip="Next">${ICON_NEXT}</button>
                <button type="button" data-connect="here" class="connect-here">Play Here</button>
            </div>`;
        }

        pop.innerHTML = `<div class="connect-title">Devices</div>${now}<div class="connect-list">${rows}</div>
            <div class="connect-hint">Turn Off Sync Across Devices in Settings -> Playback to Play Different Songs on Each Device.</div>`;
        this.renderProgress();
    }
}

const svg = (body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON_SPEAKER = svg(
    '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M12 6h.01"/><circle cx="12" cy="14" r="4"/><path d="M12 14h.01"/>'
);
const ICON_PHONE = svg('<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>');
const ICON_LAPTOP = svg(
    '<path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z"/><path d="M20.054 15.987H3.946"/>'
);
const ICON_PLAY = svg('<polygon points="6 3 20 12 6 21 6 3" fill="currentColor"/>');
const ICON_PAUSE = svg(
    '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>'
);
const ICON_PREV = svg(
    '<polygon points="19 20 9 12 19 4 19 20" fill="currentColor"/><line x1="5" x2="5" y1="19" y2="5"/>'
);
const ICON_NEXT = svg(
    '<polygon points="5 4 15 12 5 20 5 4" fill="currentColor"/><line x1="19" x2="19" y1="5" y2="19"/>'
);
const KIND_ICON = { phone: ICON_PHONE, tablet: ICON_PHONE, computer: ICON_LAPTOP };

export const deviceConnect = new DeviceConnect();
