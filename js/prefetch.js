const DEDUPED = ['getAlbum', 'getArtist', 'getPlaylist', 'getMix', 'getTrackMetadata'];
const HOVER_DELAY = 65;
const FRESH_MS = 5 * 60 * 1000;
const MAX_CONCURRENT = 2;
const MAX_QUEUE = 4;
const BUDGET_PER_MIN = 40;

function dedupe(api) {
    const inflight = new Map();
    for (const name of DEDUPED) {
        const original = api[name]?.bind(api);
        if (!original) continue;
        api[name] = (...args) => {
            while (args.length && args[args.length - 1] == null) args.pop();
            const key = `${name}:${JSON.stringify(args)}`;
            const pending = inflight.get(key);
            if (pending) return pending;
            const request = Promise.resolve(original(...args)).finally(() => inflight.delete(key));
            inflight.set(key, request);
            return request;
        };
    }
}

function parseRoute(pathname) {
    const parts = pathname.replace(/^\/+|\/+$/g, '').split('/');
    const page = parts[0];
    let rest = parts.slice(1).join('/');
    let provider = null;
    const prefix = rest.match(/^(t|tracks|mono|monochrome)\//);
    if (prefix) {
        provider = prefix[1] === 't' ? 'legacy' : 'tracks';
        rest = rest.slice(prefix[0].length);
    }
    if (!rest || rest.includes('/')) return null;
    return { page, id: decodeURIComponent(rest), provider };
}

function preloadImage(url) {
    if (!url) return;
    const img = new Image();
    img.decoding = 'async';
    img.fetchPriority = 'low';
    img.src = url;
}

function loaderFor(api, { page, id, provider }) {
    switch (page) {
        case 'album':
            return () =>
                api.getAlbum(id, provider).then((res) => {
                    if (res?.album?.cover) preloadImage(api.getCoverUrl(res.album.cover));
                });
        case 'artist':
            return () => api.getArtist(id, provider);
        case 'playlist':
            return () =>
                api.getPlaylist(id).then((res) => {
                    const cover = res?.playlist?.squareImage || res?.playlist?.image;
                    if (cover) preloadImage(api.getCoverUrl(cover, '1080'));
                });
        case 'mix':
            return () => api.getMix(id, provider);
        case 'track':
            return id.startsWith('tracker-') ? null : () => api.getTrackMetadata(id);
        default:
            return null;
    }
}

function constrained() {
    const conn = navigator.connection;
    return Boolean(conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType || ''));
}

export function initPrefetch(api) {
    if (!api || initPrefetch.done) return;
    initPrefetch.done = true;
    dedupe(api);

    const done = new Map();
    const queue = [];
    let active = 0;
    let budget = BUDGET_PER_MIN;
    setInterval(() => (budget = BUDGET_PER_MIN), 60_000);

    const pump = () => {
        while (active < MAX_CONCURRENT && queue.length && budget > 0) {
            const { key, run } = queue.pop();
            budget--;
            active++;
            Promise.resolve()
                .then(run)
                .catch(() => done.delete(key))
                .finally(() => {
                    active--;
                    pump();
                });
        }
    };

    const prefetch = (href) => {
        if (!href || constrained() || document.visibilityState !== 'visible') return;
        let url;
        try {
            url = new URL(href, location.origin);
        } catch {
            return;
        }
        if (url.origin !== location.origin || url.pathname === location.pathname) return;
        const route = parseRoute(url.pathname);
        if (!route) return;
        const key = `${route.page}:${route.provider ?? ''}:${route.id}`;
        const last = done.get(key);
        if (last && Date.now() - last < FRESH_MS) return;
        const run = loaderFor(api, route);
        if (!run) return;
        done.set(key, Date.now());
        queue.push({ key, run });
        if (queue.length > MAX_QUEUE) done.delete(queue.shift().key);
        pump();
    };

    const hrefOf = (target) => {
        const el = target instanceof Element ? target.closest('a[href], .card[data-href], [data-prefetch]') : null;
        if (!el || el.hasAttribute('download') || el.target === '_blank') return null;
        return el.dataset.prefetch || el.dataset.href || el.getAttribute('href');
    };

    let hoverTimer = 0;
    let hoverHref = null;
    document.addEventListener(
        'pointerover',
        (e) => {
            if (e.pointerType === 'touch') return;
            const href = hrefOf(e.target);
            if (href === hoverHref) return;
            clearTimeout(hoverTimer);
            hoverHref = href;
            if (href) hoverTimer = setTimeout(() => prefetch(href), HOVER_DELAY);
        },
        { passive: true }
    );
    const immediate = (e) => {
        const href = hrefOf(e.target);
        if (href) prefetch(href);
    };
    document.addEventListener('pointerdown', immediate, { passive: true, capture: true });
    document.addEventListener('touchstart', immediate, { passive: true, capture: true });
    document.addEventListener('focusin', immediate, { passive: true });

    return { prefetch };
}
