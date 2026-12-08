// Player-bar source picker. Changing the source restarts the current track
// from the same position on the new source.

import { playbackSourceSettings } from './storage.js';
import { PLAYBACK_SOURCES, sourceKeyForProvider } from './alt-source.js';
import { escapeHtml } from './utils.js';

const OPTIONS = [
    ['auto', 'Auto', 'default → pooh → senl on failure'],
    ['primary', PLAYBACK_SOURCES.primary.name, PLAYBACK_SOURCES.primary.detail],
    ['pooh', PLAYBACK_SOURCES.pooh.name, PLAYBACK_SOURCES.pooh.detail],
    ['backup', PLAYBACK_SOURCES.backup.name, PLAYBACK_SOURCES.backup.detail],
];

export function applySourceChange(player, api) {
    api?.streamCache?.clear?.();
    player?.preloadCache?.clear?.();
    if (player) player.sourceOverride = null;
    const el = player?.activeElement;
    if (!player?.currentTrack || !el) return;
    const resumeAt = el.currentTime || 0;
    const wasPlaying = !el.paused;
    void player.playTrackFromQueue(resumeAt).then(() => {
        if (!wasPlaying) player.activeElement?.pause?.();
    });
}

export function initSourceMenu(player, api) {
    const btn = document.getElementById('source-btn');
    if (!btn) return;
    let menu = null;

    const close = () => {
        menu?.remove();
        menu = null;
        btn.setAttribute('aria-expanded', 'false');
    };

    const open = () => {
        const current = playbackSourceSettings.get();
        const servingKey = player.currentStreamInfo ? sourceKeyForProvider(player.currentStreamInfo.provider) : null;
        menu = document.createElement('div');
        menu.className = 'source-menu';
        menu.setAttribute('role', 'menu');
        menu.innerHTML =
            `<div class="source-menu-title">Playback source</div>` +
            OPTIONS.map(
                ([value, name, detail]) =>
                    `<button role="menuitemradio" aria-checked="${value === current}" data-value="${value}" class="${
                        value === current ? 'active' : ''
                    }"><span class="source-menu-name">${escapeHtml(name)}${
                        value === servingKey ? ' <em>playing</em>' : ''
                    }</span><span class="source-menu-detail">${escapeHtml(detail)}</span></button>`
            ).join('');
        document.body.appendChild(menu);
        const r = btn.getBoundingClientRect();
        const w = menu.offsetWidth;
        menu.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8))}px`;
        menu.style.bottom = `${window.innerHeight - r.top + 8}px`;
        btn.setAttribute('aria-expanded', 'true');
        menu.addEventListener('click', (e) => {
            const value = e.target.closest('button[data-value]')?.dataset.value;
            if (!value) return;
            close();
            if (value === playbackSourceSettings.get()) return;
            playbackSourceSettings.set(value);
            applySourceChange(player, api);
        });
    };

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (menu) close();
        else open();
    });
    document.addEventListener('mousedown', (e) => {
        if (menu && !menu.contains(e.target) && !btn.contains(e.target)) close();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close();
    });

    const syncTitle = () => {
        const key = playbackSourceSettings.get();
        btn.title = `Playback source: ${key === 'auto' ? 'Auto' : PLAYBACK_SOURCES[key].name}`;
        btn.classList.toggle('active', key !== 'auto');
    };
    syncTitle();
    window.addEventListener('playback-source-changed', syncTitle);
}
