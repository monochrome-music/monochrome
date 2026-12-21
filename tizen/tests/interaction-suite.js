// Interaction suite executed inside the running Monochrome app through the
// Tizen debug bridge. Read-only with respect to user data: it never deletes
// playlists, logs out, downloads, donates or starts a stream.
// eslint-disable-next-line @typescript-eslint/no-floating-promises -- evaluated/awaited by the debug bridge
(async () => {
    const results = [];
    const errors = [];
    const originalError = console.error;
    console.error = (...args) => {
        errors.push(args.map(String).join(' ').slice(0, 300));
        originalError.apply(console, args);
    };

    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const settle = (quiet = 350, max = 8000) =>
        new Promise((resolve) => {
            const started = performance.now();
            let last = started;
            const observer = new MutationObserver(() => {
                last = performance.now();
            });
            observer.observe(document.body, { childList: true, subtree: true, attributes: true });
            const check = () => {
                if (performance.now() - last > quiet || performance.now() - started > max) {
                    observer.disconnect();
                    resolve();
                } else {
                    setTimeout(check, 100);
                }
            };
            setTimeout(check, 100);
        });
    const waitFor = async (fn, timeout = 10000) => {
        const started = performance.now();
        while (performance.now() - started < timeout) {
            try {
                if (fn()) return true;
            } catch {
                /* keep polling */
            }
            await wait(250);
        }
        return false;
    };
    const nav = async (route) => {
        history.pushState({}, '', route);
        window.dispatchEvent(new PopStateEvent('popstate'));
        await settle();
    };
    const activePages = () => [...document.querySelectorAll('.page.active')].map((page) => page.id.replace(/^page-/, ''));
    const visible = (el) => {
        if (!el || !el.isConnected) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden';
    };
    const display = (value) => {
        if (value === null || value === undefined) return String(value);
        if (typeof value === 'object') {
            try {
                return JSON.stringify(value);
            } catch {
                return String(value);
            }
        }
        return String(value);
    };
    const test = async (id, feature, action, expected, fn) => {
        const started = performance.now();
        try {
            const actual = await fn();
            const pass =
                typeof expected === 'function'
                    ? !!expected(actual)
                    : expected instanceof RegExp
                      ? expected.test(display(actual))
                      : display(actual) === String(expected);
            results.push({ id, feature, action, expected: display(expected), actual: display(actual), pass, ms: Math.round(performance.now() - started), error: null });
        } catch (error) {
            results.push({ id, feature, action, expected: display(expected), actual: 'EXCEPTION', pass: false, ms: Math.round(performance.now() - started), error: String((error && error.stack) || error).slice(0, 500) });
        }
    };
    const info = (id, feature, action, fn) => test(id, feature, action, () => true, fn);
    const key = (name, options = {}) =>
        document.dispatchEvent(
            new KeyboardEvent('keydown', { key: name, code: name, bubbles: true, cancelable: true, ...options })
        );

    const sampleFps = (ms) =>
        new Promise((resolve) => {
            const started = performance.now();
            let frames = 0;
            let last = started;
            let maxGap = 0;
            const tick = (now) => {
                frames++;
                if (now - last > maxGap) maxGap = now - last;
                last = now;
                if (now - started < ms) requestAnimationFrame(tick);
                else resolve({ fps: +(frames / ((performance.now() - started) / 1000)).toFixed(1), maxGap: Math.round(maxGap) });
            };
            requestAnimationFrame(tick);
        });

    await nav('/');
    const startupFps = await sampleFps(2000);

    // ---------------------------------------------------------------- routes
    const routes = [
        ['/', 'home'],
        ['/library', 'library'],
        ['/recent', 'recent'],
        ['/unreleased', 'unreleased'],
        ['/settings', 'settings'],
        ['/about', 'about'],
        ['/download', 'download'],
        ['/parties', 'parties'],
        ['/podcasts', 'podcasts-browse'],
        ['/search/daft%20punk', 'search'],
    ];
    for (const [route, page] of routes) {
        await test(`R-${page}`, 'routing', `open ${route}`, page, async () => {
            await nav(route);
            return activePages().join(',') || 'none';
        });
    }

    // ---------------------------------------------------------------- search
    const resultTabs = () => [...document.querySelectorAll('.search-tabs')].find((group) => group.querySelector('[data-tab="tracks"]'));
    const ensureTracksTab = async () => {
        resultTabs()?.querySelector('[data-tab="tracks"]')?.click();
        await waitFor(() => document.querySelectorAll('#page-search .track-item').length > 0, 20000);
    };
    await nav('/search/daft%20punk');
    await ensureTracksTab();
    await test('S-1', 'search', 'results title', /daft punk/i, () => document.getElementById('search-results-title')?.textContent || 'none');
    await test('S-2', 'search', 'track rows rendered', (n) => Number(n) > 0, () => document.querySelectorAll('#page-search .track-item').length);
    for (const tab of ['albums', 'artists', 'tracks']) {
        await test(`S-${tab}`, 'search', `switch to ${tab} tab`, tab, async () => {
            resultTabs()?.querySelector(`[data-tab="${tab}"]`)?.click();
            await settle();
            const active = [...(resultTabs()?.querySelectorAll('.search-tab.active') || [])].map((t) => t.dataset.tab);
            return active.join(',') || 'none';
        });
    }
    // The API search is fuzzy, so a nonsense query still returns results. The
    // honest check is that the page handles it without an error.
    await test('S-nonsense', 'search', 'nonsense query handled', (r) => !!r.title, async () => {
        await nav('/search/zzzzzzzzzzzzzzzz');
        await wait(2500);
        return {
            title: document.getElementById('search-results-title')?.textContent || null,
            tracks: document.querySelectorAll('#page-search .track-item').length,
        };
    });

    // -------------------------------------------------------- detail pages
    await nav('/search/daft%20punk');
    await ensureTracksTab();
    await test('D-artist', 'artist page', 'open first artist', 'artist', async () => {
        const link = [...document.querySelectorAll('.artist-link, [data-artist-id]')].find(visible);
        if (!link) return 'no artist link';
        link.click();
        await settle();
        return activePages().join(',') || 'none';
    });
    await nav('/search/daft%20punk');
    await ensureTracksTab();
    await test('D-album', 'album page', 'open first album card', 'album', async () => {
        resultTabs()?.querySelector('[data-tab="albums"]')?.click();
        await settle();
        const card = [...document.querySelectorAll('#page-search .card, #page-search .album-card')].find(visible);
        if (!card) return 'no album card';
        card.click();
        await settle();
        return activePages().join(',') || 'none';
    });

    // -------------------------------------------------------- player toggles
    await nav('/');
    await test(
        'P-mute',
        'player',
        'mute toggles and restores',
        (r) => typeof r.before === 'boolean' && r.muted !== r.before && r.afterRestore === r.before,
        async () => {
            const audio = document.getElementById('audio-player');
            const before = audio?.muted;
            document.getElementById('volume-btn')?.click();
            await wait(400);
            const muted = audio?.muted;
            document.getElementById('volume-btn')?.click();
            await wait(400);
            return { before, muted, afterRestore: audio?.muted };
        }
    );
    await test('P-shuffle', 'player', 'shuffle toggles active', (r) => r.after !== r.before, async () => {
        // Re-query after each click: the player bar may re-render the button.
        const read = () => document.getElementById('shuffle-btn')?.className;
        const before = read();
        document.getElementById('shuffle-btn')?.click();
        await wait(500);
        const after = read();
        document.getElementById('shuffle-btn')?.click();
        return { before, after };
    });
    await test('P-repeat', 'player', 'repeat cycles state', (r) => r.states.length >= 3 && new Set(r.states).size >= 2, async () => {
        const read = () => document.getElementById('repeat-btn')?.className;
        const states = [read()];
        for (let i = 0; i < 3; i++) {
            document.getElementById('repeat-btn')?.click();
            await wait(350);
            states.push(read());
        }
        return { states };
    });
    await test('P-queue', 'player', 'queue panel opens', 'opened', async () => {
        document.getElementById('queue-btn')?.click();
        await settle();
        const panel = document.getElementById('side-panel');
        const content = document.getElementById('side-panel-content');
        // The queue button is always visible, so only the side panel itself
        // (queue view with rendered content) proves that the panel opened.
        const opened =
            !!panel &&
            panel.classList.contains('active') &&
            panel.dataset.view === 'queue' &&
            visible(panel) &&
            !!content?.children.length;
        // Clicking the queue button again closes the same view.
        if (panel?.classList.contains('active')) document.getElementById('queue-btn')?.click();
        await wait(300);
        return opened ? 'opened' : 'not visible';
    });
    await test('P-lyrics', 'player', 'lyrics panel opens', 'opened', async () => {
        document.getElementById('toggle-lyrics-btn')?.click();
        await settle();
        const opened = [...document.querySelectorAll('[id*="lyrics"], .lyrics-panel')].some(visible);
        key('Escape', { keyCode: 27, which: 27 });
        await wait(300);
        return opened ? 'opened' : 'not visible';
    });
    // Only exercise play/pause when nothing is loaded: with a current track the
    // click would start a stream. Production builds do not expose the Player
    // instance, so fall back to the now-playing bar (its default title stays
    // until a track is set).
    const currentTrack = () => {
        const player = window.monochrome?.Player?.instance;
        if (player) return player.currentTrack;
        const title = document.querySelector('.now-playing-bar .title')?.textContent?.trim() || '';
        return !title || title === 'Select a song' ? null : title;
    };
    if (!currentTrack()) {
        await test('P-play-no-track', 'player', 'play/pause is safe', 'ok', async () => {
            document.querySelector('.now-playing-bar .play-pause-btn')?.click();
            await wait(300);
            return 'ok';
        });
    }

    // -------------------------------------------------------- menus / modals
    await test('M-account', 'account menu', 'account dropdown opens', (state) => state === 'active', async () => {
        document.getElementById('header-account-btn')?.click();
        await wait(500);
        const menu = document.getElementById('header-account-dropdown');
        const state = menu?.classList.contains('active') ? 'active' : 'none';
        document.getElementById('header-account-btn')?.click();
        await wait(300);
        return state;
    });
    await test('M-palette', 'command palette', 'Ctrl+K toggles palette', 'opened', async () => {
        const palette = () => document.getElementById('command-palette-overlay');
        if (visible(palette())) {
            palette()?.querySelector('#command-palette-input')?.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true })
            );
            await wait(400);
        }
        key('k', { ctrlKey: true });
        await waitFor(() => visible(palette()), 4000);
        const opened = visible(palette()) ? 'opened' : 'not found';
        palette()?.querySelector('#command-palette-input')?.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true })
        );
        await wait(300);
        return opened;
    });
    await test('M-context', 'context menu', 'track menu opens', 'opened', async () => {
        await nav('/search/daft%20punk');
        await ensureTracksTab();
        document.querySelector('.track-menu-btn')?.click();
        await wait(600);
        const menu = document.getElementById('context-menu');
        const opened = visible(menu) ? 'opened' : 'not visible';
        key('Escape', { keyCode: 27, which: 27 });
        await wait(300);
        return opened;
    });

    // ---------------------------------------------------------------- settings
    await nav('/settings');
    await test('T-tabs', 'settings', 'every settings tab opens its area', (r) => r.total > 0 && r.failed === 0, async () => {
        const tabs = [...document.querySelectorAll('.settings-tab')];
        const details = [];
        let passed = 0;
        let failed = 0;
        for (const tab of tabs) {
            tab.click();
            await wait(350);
            const content = document.getElementById(`settings-tab-${tab.dataset.tab}`);
            const ok = !!content?.classList.contains('active');
            if (ok) passed++;
            else failed++;
            details.push({
                tab: tab.dataset.tab,
                ok,
                controls: content ? content.querySelectorAll('button, input, select, textarea').length : 0,
                headings: content
                    ? [...content.querySelectorAll('h1, h2, h3, h4, .settings-section-title')]
                          .slice(0, 5)
                          .map((h) => (h.innerText || '').trim().slice(0, 30))
                    : [],
            });
        }
        tabs[0]?.click();
        return { total: tabs.length, passed, failed, details };
    });
    await info('T-areas', 'settings', 'all settings areas exist', () =>
        [...document.querySelectorAll('.settings-tab-content')].map((c) => c.id)
    );

    // ------------------------------------------------------- remote-nav layer
    await nav('/');
    await test('K-layer', 'tv navigation', 'navigation layer loaded', 'ready', () =>
        document.getElementById('tizen-tv-navigation-style') ? 'ready' : 'missing'
    );
    await test('K-focus', 'tv navigation', 'ArrowDown moves focus', (ok) => ok === true, async () => {
        document.activeElement?.blur?.();
        key('ArrowDown', { keyCode: 40, which: 40 });
        await wait(300);
        return document.activeElement !== document.body && document.activeElement != null;
    });
    await test('K-enter', 'tv navigation', 'Enter activates focused link', '/library', async () => {
        document.querySelector('a[href="/library"]')?.focus();
        key('Enter', { keyCode: 13, which: 13 });
        await settle();
        return location.pathname;
    });
    await test('K-back', 'tv navigation', 'Back leaves the opened route', (r) => r.left === true, async () => {
        const from = location.pathname;
        key('XF86Back', { code: 'Escape', keyCode: 10009, which: 10009 });
        await settle();
        const to = location.pathname;
        return { from, to, left: to !== from };
    });

    // -------------------------------------------------------------- metrics
    await nav('/');
    await wait(3000); // let background work from the suite settle before sampling
    const endFps = await sampleFps(2000);
    const navEntry = performance.getEntriesByType('navigation')[0];

    console.error = originalError;
    const summary = {
        generatedAt: new Date().toISOString(),
        href: location.href,
        userAgent: navigator.userAgent,
        navigation: navEntry ? { domContentLoaded: Math.round(navEntry.domContentLoadedEventEnd), load: Math.round(navEntry.loadEventEnd) } : null,
        domNodes: document.querySelectorAll('*').length,
        fps: { startup: startupFps, end: endFps },
        ignored: ['donate page', 'sidebar footer links'],
        consoleErrors: errors,
        passed: results.filter((r) => r.pass).length,
        failed: results.filter((r) => !r.pass).length,
        results,
    };
    return JSON.stringify(summary);
})()
