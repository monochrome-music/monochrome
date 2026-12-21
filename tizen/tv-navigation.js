/*
 * Tizen TV compatibility layer for Monochrome Music.
 *
 * The website is a pointer-first web app: most controls are <div> elements with
 * click handlers and nothing is focusable, so a TV remote cannot operate it.
 * This file adds spatial navigation with the remote's arrow keys, Enter/Space
 * activation, Back handling and media keys. It keeps the website's layout and
 * behavior intact, but scales base typography for 10-foot TV readability and
 * draws a focus ring around the focused control.
 *
 * Loaded only by the Tizen packaging build (dist/tizen-wgt).
 */
(() => {
    'use strict';

    const FOCUS_CSS = `
        /* 10-foot TV readability: larger base typography for the Tizen package only. */
        html { font-size: 125% !important; }
        :focus { outline: 3px solid #6cb6ff !important; outline-offset: 2px !important; }
        :focus:not(:focus-visible) { outline: 3px solid #6cb6ff !important; }
    `;

    const NATIVE_SELECTOR = [
        'a[href]',
        'button',
        'input:not([type="hidden"])',
        'select',
        'textarea',
        '[tabindex]:not([tabindex="-1"])',
        '[contenteditable="true"]',
    ].join(',');

    const OVERLAY_SELECTOR = [
        '.modal.active',
        '#context-menu',
        '#sort-menu',
        '#download-choice-menu',
        '#export-playlist-menu',
        '#eq-node-context-menu',
        '#eq-empty-context-menu',
        '#fullscreen-cover-overlay',
        '#command-palette-overlay',
        '[role="dialog"]',
    ].join(',');

    const candidates = [];
    // Arrow keys replayed for the website's own shortcuts must not be captured
    // (and replayed again) by this layer.
    const replayedEvents = new WeakSet();
    let dirty = true;
    let _lastMutation = 0;

    function log(...args) {
        console.log('[tizen-tv-nav]', ...args);
    }

    function injectStyle() {
        const style = document.createElement('style');
        style.id = 'tizen-tv-navigation-style';
        style.textContent = FOCUS_CSS;
        document.head.appendChild(style);
    }

    function isDisabled(el) {
        return (
            el.disabled === true ||
            el.getAttribute('aria-disabled') === 'true' ||
            !!el.closest('[aria-hidden="true"]')
        );
    }

    function isVisible(el) {
        if (!el.isConnected || isDisabled(el)) return false;
        if (el.tagName === 'OPTION') return false;
        let rect;
        try {
            rect = el.getBoundingClientRect();
        } catch {
            return false;
        }
        if (rect.width <= 0 || rect.height <= 0) return false;
        try {
            if (typeof el.checkVisibility === 'function') {
                return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
            }
        } catch {
            /* fall through to the basic checks */
        }
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
    }

    function isSemantic(el) {
        return el.matches('a[href], button, input, select, textarea, [role="button"], [role="menuitem"], [role="tab"]');
    }

    function depth(el) {
        let d = 0;
        while (el.parentElement) {
            d += 1;
            el = el.parentElement;
        }
        return d;
    }

    function rebuild() {
        const started = performance.now();
        candidates.length = 0;

        const raw = [];
        const all = document.body.querySelectorAll('*');
        for (const el of all) {
            // Cheap checks first: most nodes are neither native controls nor
            // clickable, and getBoundingClientRect (forced layout) is the
            // expensive part of the scan.
            let native = false;
            try {
                native = el.matches(NATIVE_SELECTOR);
            } catch {
                native = false;
            }
            let pointer = false;
            if (!native) {
                try {
                    pointer = getComputedStyle(el).cursor === 'pointer';
                } catch {
                    pointer = false;
                }
            }
            if (!native && !pointer) continue;
            if (!isVisible(el)) continue;
            raw.push(el);
        }

        // Icon <svg>/<path>/<span> children inherit cursor:pointer from their
        // button. Keep the actionable control, not every descendant.
        raw.sort((a, b) => depth(a) - depth(b));
        for (const el of raw) {
            const keptAncestor = candidates.find((k) => k.contains(el));
            if (keptAncestor) {
                if (!isSemantic(el) || isSemantic(keptAncestor)) continue;
                candidates.splice(candidates.indexOf(keptAncestor), 1);
            }
            if (!el.hasAttribute('tabindex') && !el.matches(NATIVE_SELECTOR)) {
                el.setAttribute('tabindex', '0');
            }
            candidates.push(el);
        }

        // Depth was only needed for the de-duplication pass; navigation must
        // follow document order so focus moves in the order the user sees.
        candidates.sort((a, b) =>
            a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
        );

        dirty = false;
        log(`candidates: ${candidates.length} (scan ${Math.round(performance.now() - started)} ms)`);
    }

    function ensureCandidates() {
        if (!dirty) return;
        // Refresh in the background; a key press must never pay for the scan.
        // Only the very first scan (empty list) is allowed to run synchronously.
        if (candidates.length === 0) rebuild();
    }

    function activeScope() {
        const overlays = [...document.querySelectorAll(OVERLAY_SELECTOR)].filter(isVisible);
        return overlays.length ? overlays[overlays.length - 1] : null;
    }

    function scopeCandidates(scope) {
        ensureCandidates();
        const collect = () => candidates.filter((el) => el.isConnected && isVisible(el));
        let list = collect();
        // The page changed and every cached element is gone: rescan once now.
        if (list.length === 0 && candidates.length > 0) {
            rebuild();
            list = collect();
        }
        if (!scope) return list;
        const inside = list.filter((el) => scope.contains(el));
        return inside.length ? inside : list;
    }

    function center(rect) {
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }

    function findAll(direction) {
        const scope = activeScope();
        const list = scopeCandidates(scope);
        const current = document.activeElement;
        const from = current && current !== document.body && current.getBoundingClientRect
            ? center(current.getBoundingClientRect())
            : { x: 0, y: 0 };

        let best = null;
        let bestScore = Infinity;
        for (const el of list) {
            if (el === current) continue;
            const rect = el.getBoundingClientRect();
            const to = center(rect);
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            let primary;
            let secondary;
            if (direction === 'down') {
                primary = dy;
                secondary = Math.abs(dx);
            } else if (direction === 'up') {
                primary = -dy;
                secondary = Math.abs(dx);
            } else if (direction === 'right') {
                primary = dx;
                secondary = Math.abs(dy);
            } else {
                primary = -dx;
                secondary = Math.abs(dy);
            }
            if (primary <= 4) continue;
            const score = primary + secondary * 2.5;
            if (score < bestScore) {
                bestScore = score;
                best = el;
            }
        }
        return best;
    }

    function focusElement(el) {
        if (!el) return false;
        try {
            el.focus({ preventScroll: true });
        } catch {
            return false;
        }
        try {
            el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } catch {
            /* older engines */
        }
        return document.activeElement === el;
    }

    function firstInScope() {
        const scope = activeScope();
        const list = scopeCandidates(scope);
        if (!list.length) return false;
        const preferred =
            list.find((el) => el.matches('a.active, [aria-current="page"], .active[role="tab"]')) ||
            list.find((el) => !el.matches('input, textarea, [contenteditable="true"], img, svg, audio, video')) ||
            list[0];
        return focusElement(preferred);
    }

    function activate(el) {
        if (!el || el === document.body) return false;
        try {
            el.click();
            return true;
        } catch (error) {
            log('activate failed', error);
            return false;
        }
    }

    function closeTopOverlay() {
        const scope = activeScope();
        if (!scope) return false;
        // Dispatch on the focused control when it belongs to the overlay: the
        // command palette, for example, only handles Escape on its input.
        const focused = document.activeElement;
        const target = focused && scope.contains(focused) ? focused : scope;
        target.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'Escape',
                code: 'Escape',
                keyCode: 27,
                which: 27,
                bubbles: true,
                cancelable: true,
            })
        );
        // Some menus only close from their own handlers; clicking the overlay or
        // a close control is the safe fallback.
        if (scope.isConnected && isVisible(scope)) {
            const close =
                scope.querySelector('.modal-x, .close, [data-close], [aria-label="Close"], .modal-overlay') ||
                [...scope.querySelectorAll('button')].find((b) => /cancel|close/i.test(b.textContent || ''));
            if (close) close.click();
        }
        return true;
    }

    function handleBack(event) {
        if (closeTopOverlay()) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        const path = location.pathname.replace(/\/+$/, '') || '/';
        if (path !== '/' && path !== '/index.html' && path !== '/home') {
            event.preventDefault();
            event.stopPropagation();
            history.back();
        }
        // At the root: let the platform close the application.
    }

    function mediaTarget(selector) {
        return [...document.querySelectorAll(selector)].find(isVisible) || null;
    }

    function handleMedia(event) {
        const key = event.key;
        const actions = {
            MediaPlayPause: () => activate(mediaTarget('#play-pause-btn, .play-pause-btn')),
            MediaPlay: () => {
                const audio = document.getElementById('audio-player');
                if (audio) audio.play().catch(() => {});
            },
            MediaPause: () => {
                const audio = document.getElementById('audio-player');
                if (audio) audio.pause();
            },
            MediaStop: () => {
                const audio = document.getElementById('audio-player');
                if (audio) {
                    audio.pause();
                    audio.currentTime = 0;
                }
            },
            MediaTrackNext: () => activate(mediaTarget('#next-btn')),
            MediaTrackPrevious: () => activate(mediaTarget('#prev-btn')),
            MediaFastForward: () => {
                const audio = document.getElementById('audio-player');
                if (audio) audio.currentTime = Math.min(audio.duration || Infinity, audio.currentTime + 10);
            },
            MediaRewind: () => {
                const audio = document.getElementById('audio-player');
                if (audio) audio.currentTime = Math.max(0, audio.currentTime - 10);
            },
        };
        const action = actions[key];
        if (!action) return false;
        event.preventDefault();
        event.stopPropagation();
        action();
        return true;
    }

    function onKeyDown(event) {
        if (replayedEvents.has(event)) return;
        if (event.defaultPrevented) return;
        if (event.ctrlKey || event.altKey || event.metaKey) return;

        if (handleMedia(event)) return;

        const target = event.target;
        const typing =
            target &&
            target.matches &&
            target.matches('input, textarea, select, [contenteditable="true"]');

        const backKey = event.key === 'XF86Back' || event.keyCode === 10009;
        if (backKey && typing) {
            // First Back press dismisses the on-screen keyboard, not the page.
            event.preventDefault();
            event.stopPropagation();
            target.blur();
            return;
        }
        if (backKey || (event.key === 'Escape' && !typing)) {
            handleBack(event);
            return;
        }

        const direction = {
            ArrowUp: 'up',
            ArrowDown: 'down',
            ArrowLeft: 'left',
            ArrowRight: 'right',
        }[event.key];
        if (direction) {
            if (typing) return; // keep caret and the app's own list navigation
            event.preventDefault();
            event.stopPropagation();

            const current = document.activeElement;
            if (!current || current === document.body) {
                firstInScope();
                return;
            }
            const next = findAll(direction);
            if (next) {
                focusElement(next);
            } else {
                // No candidate: let the website's own arrow-key shortcut run
                // (e.g. seek) by replaying the key without our interception.
                const replay = new KeyboardEvent('keydown', {
                    key: event.key,
                    code: event.code,
                    keyCode: event.keyCode,
                    which: event.which,
                    bubbles: true,
                    cancelable: true,
                });
                // The website's shortcut handler assumes an Element target
                // (e.target.matches); document is not one.
                const replayTarget = event.target instanceof Element ? event.target : document.body;
                replayedEvents.add(replay);
                replayTarget.dispatchEvent(replay);
            }
            return;
        }

        if (event.key === 'Enter' || event.key === ' ') {
            if (typing) return;
            const current = document.activeElement;
            if (!current || current === document.body) {
                event.preventDefault();
                firstInScope();
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            activate(current);
        }
    }

    function init() {
        injectStyle();
        let rebuildTimer = 0;
        const scheduleRebuild = () => {
            clearTimeout(rebuildTimer);
            rebuildTimer = setTimeout(() => {
                if (!dirty) return;
                try {
                    rebuild();
                } catch (error) {
                    log('background scan failed', error);
                }
            }, 800);
        };
        const observer = new MutationObserver(() => {
            dirty = true;
            _lastMutation = performance.now();
            scheduleRebuild();
        });
        observer.observe(document.body, { childList: true, subtree: true });
        document.addEventListener('keydown', onKeyDown, true);
        // Rebuild once so the first key press is fast.
        setTimeout(() => {
            try {
                rebuild();
            } catch (error) {
                log('initial scan failed', error);
            }
        }, 1500);
        log('ready');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
