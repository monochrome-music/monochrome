import { SVG_DOWNLOAD, SVG_EXTERNAL_LINK } from './icons.ts';
import { originalUserAgent } from './platform-detection.js';
import { sanitizeHttpUrl } from './security.js';

const REPOS = {
    mobile: 'monochrome-music/mobile',
    desktop: 'monochrome-music/desktop-app',
};

export const PLATFORMS = [
    {
        id: 'android',
        repo: 'mobile',
        files: [{ label: 'Download APK', match: /\.apk$/i }],
    },
    {
        id: 'ios',
        repo: 'mobile',
        files: [{ label: 'Download IPA', match: /\.ipa$/i }],
        source: /^source\.json$/i,
    },
    {
        id: 'windows',
        repo: 'desktop',
        files: [
            { label: 'Installer (.exe)', match: /x64-setup\.exe$/i },
            { label: 'MSI', match: /\.msi$/i },
        ],
    },
    {
        id: 'macos',
        repo: 'desktop',
        files: [{ label: 'Apple Silicon (.dmg)', match: /aarch64\.dmg$/i }],
    },
    {
        id: 'linux',
        repo: 'desktop',
        files: [
            { label: 'AppImage', match: /\.AppImage$/i },
            { label: '.deb', match: /\.deb$/i },
            { label: '.rpm', match: /\.rpm$/i },
        ],
    },
];

const cache = new Map();

export function releasesUrl(repo) {
    return `https://github.com/${REPOS[repo]}/releases/latest`;
}

export async function fetchRelease(repo, fetchImpl = fetch) {
    if (cache.has(repo)) return cache.get(repo);
    const request = fetchImpl(`https://api.github.com/repos/${REPOS[repo]}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
    }).then((res) => {
        if (!res.ok) throw new Error(`GitHub ${res.status}`);
        return res.json();
    });
    cache.set(repo, request);
    request.catch(() => cache.delete(repo));
    return request;
}

export function pickFiles(platform, release) {
    const assets = (release?.assets || []).filter((a) => !/\.sig$/i.test(a.name));
    const files = platform.files
        .map((f) => {
            const asset = assets.find((a) => f.match.test(a.name));
            return asset ? { label: f.label, url: asset.browser_download_url, size: asset.size } : null;
        })
        .filter(Boolean);
    const source = platform.source ? assets.find((a) => platform.source.test(a.name)) : null;
    return { files, sourceUrl: source?.browser_download_url || null };
}

export function versionOf(release) {
    return String(release?.tag_name || release?.name || '').replace(/^v/i, '');
}

export function formatSize(bytes) {
    if (!bytes) return '';
    const mb = bytes / 1048576;
    return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

export function detectPlatform(ua = originalUserAgent, touchPoints = navigator.maxTouchPoints || 0) {
    const s = ua.toLowerCase();
    if (s.includes('android')) return 'android';
    if (/iphone|ipad|ipod/.test(s) || (s.includes('mac') && touchPoints > 1)) return 'ios';
    if (s.includes('windows')) return 'windows';
    if (s.includes('mac')) return 'macos';
    if (s.includes('linux') || s.includes('x11')) return 'linux';
    return null;
}

function link(href, text, className, { iconFn = null, tooltip = '', description = '' } = {}) {
    const a = document.createElement('a');
    a.href = href;
    a.className = className;
    a.rel = 'noopener noreferrer';
    a.target = '_blank';
    if (iconFn) {
        a.innerHTML = iconFn(16);
    }
    const label = document.createElement('span');
    label.textContent = text;
    a.append(label);
    if (tooltip) a.dataset.tooltip = tooltip;
    if (description) a.dataset.tooltipDescription = description;
    return a;
}

function fillCard(card, platform, release) {
    const actions = card.querySelector('.app-download-actions');
    const meta = card.querySelector('.app-download-version');
    const platformName = card.querySelector('.app-download-head h3')?.textContent?.trim() || platform.id;
    actions.replaceChildren();
    if (!release) {
        meta.textContent = '';
        actions.append(
            link(releasesUrl(platform.repo), 'View on GitHub', 'btn-secondary app-download-main', {
                iconFn: SVG_EXTERNAL_LINK,
                tooltip: `${platformName} Releases`,
                description: `Open Latest ${platformName} Builds on GitHub`,
            })
        );
        return;
    }
    const { files, sourceUrl } = pickFiles(platform, release);
    const safeFiles = files
        .map((f) => ({ ...f, url: sanitizeHttpUrl(f.url, { requireHttps: true }) }))
        .filter((f) => f.url);
    meta.textContent = versionOf(release) ? `v${versionOf(release)}` : '';
    if (!safeFiles.length) {
        actions.append(
            link(releasesUrl(platform.repo), 'View on GitHub', 'btn-secondary app-download-main', {
                iconFn: SVG_EXTERNAL_LINK,
                tooltip: `${platformName} Releases`,
                description: `Open Latest ${platformName} Builds on GitHub`,
            })
        );
        return;
    }
    const isRecommended = card.classList.contains('recommended');
    safeFiles.forEach((f, i) => {
        const size = formatSize(f.size);
        const variant = isRecommended && i === 0 ? 'btn-primary app-download-main' : i === 0 ? 'btn-secondary app-download-main' : 'btn-secondary app-download-alt';
        const a = link(f.url, f.label, variant, {
            iconFn: SVG_DOWNLOAD,
            tooltip: `Download ${f.label}`,
            description: size ? `Download ${platformName} Package (${size})` : `Download ${platformName} Package`,
        });
        if (size) {
            const span = document.createElement('span');
            span.className = 'app-download-size';
            span.textContent = size;
            a.append(span);
        }
        actions.append(a);
    });
    const safeSource = sanitizeHttpUrl(sourceUrl, { requireHttps: true });
    if (safeSource) {
        const enc = encodeURIComponent(safeSource);
        const row = document.createElement('div');
        row.className = 'app-download-sources';
        row.append(
            link(`altstore://source?url=${enc}`, 'Add to AltStore', 'app-download-source', {
                tooltip: 'Add AltStore Source',
                description: 'Subscribe to Automatic iOS Updates in AltStore',
            }),
            link(`sidestore://source?url=${enc}`, 'Add to SideStore', 'app-download-source', {
                tooltip: 'Add SideStore Source',
                description: 'Subscribe to Automatic iOS Updates in SideStore',
            })
        );
        actions.append(row);
    }
}

export async function renderDownloadPage(root = document.getElementById('page-download')) {
    if (!root) return;
    const mine = detectPlatform();
    const cards = new Map();
    root.querySelectorAll('.app-download-card').forEach((card) => {
        cards.set(card.dataset.platform, card);
        card.classList.toggle('recommended', card.dataset.platform === mine);
    });
    const grid = root.querySelector('.app-download-grid');
    const first = mine && cards.get(mine);
    if (grid && first) grid.prepend(first);
    const results = await Promise.all(
        Object.keys(REPOS).map((repo) =>
            fetchRelease(repo)
                .then((release) => [repo, release])
                .catch(() => [repo, null])
        )
    );
    const releases = Object.fromEntries(results);
    PLATFORMS.forEach((platform) => {
        const card = cards.get(platform.id);
        if (card) fillCard(card, platform, releases[platform.repo]);
    });
}
