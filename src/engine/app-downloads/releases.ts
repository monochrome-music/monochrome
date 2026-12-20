import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';

export type RepoKey = 'mobile' | 'desktop';
export type PlatformId = 'android' | 'ios' | 'windows' | 'macos' | 'linux';

interface ReleaseAsset {
    name: string;
    size: number;
    browser_download_url: string;
}

export interface Release {
    tag_name?: string;
    name?: string;
    assets?: ReleaseAsset[];
}

export interface Platform {
    id: PlatformId;
    repo: RepoKey;
    files: { label: string; match: RegExp }[];
    source?: RegExp;
}

interface PickedFile {
    label: string;
    url: string;
    size: number;
}

const REPOS: Record<RepoKey, string> = {
    mobile: 'monochrome-music/mobile',
    desktop: 'monochrome-music/desktop-app',
};

const translated = (key: MessageKey, match: RegExp): { label: string; match: RegExp } => ({
    get label() {
        return i18n.t(key);
    },
    match,
});

export const PLATFORMS: Platform[] = [
    { id: 'android', repo: 'mobile', files: [translated('engine.releases.downloadApk', /\.apk$/i)] },
    {
        id: 'ios',
        repo: 'mobile',
        files: [translated('engine.releases.downloadIpa', /\.ipa$/i)],
        source: /^source\.json$/i,
    },
    {
        id: 'windows',
        repo: 'desktop',
        files: [translated('engine.releases.installer', /x64-setup\.exe$/i), { label: 'MSI', match: /\.msi$/i }],
    },
    { id: 'macos', repo: 'desktop', files: [translated('engine.releases.appleSilicon', /aarch64\.dmg$/i)] },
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

const cache = new Map<RepoKey, Promise<Release>>();

export const releasesUrl = (repo: RepoKey): string => `https://github.com/${REPOS[repo]}/releases/latest`;

export const obtainiumLink = (repo: RepoKey): string => `obtainium://add/https://github.com/${REPOS[repo]}`;

export const releasesPageUrl = (repo: RepoKey): string => `https://github.com/${REPOS[repo]}/releases`;

export const fetchRelease = (repo: RepoKey, fetchImpl: typeof fetch = fetch): Promise<Release> => {
    const cached = cache.get(repo);
    if (cached) return cached;
    const request = fetchImpl(`https://api.github.com/repos/${REPOS[repo]}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
    }).then(async (res) => {
        if (!res.ok) throw new Error(`GitHub ${res.status}`);
        return (await res.json()) as Release;
    });
    cache.set(repo, request);
    request.catch(() => cache.delete(repo));
    return request;
};

export const pickFiles = (
    platform: Platform,
    release: Release | null
): { files: PickedFile[]; sourceUrl: string | null } => {
    const assets = (release?.assets ?? []).filter((a) => !/\.sig$/i.test(a.name));
    const files = platform.files.flatMap((f) => {
        const asset = assets.find((a) => f.match.test(a.name));
        return asset ? [{ label: f.label, url: asset.browser_download_url, size: asset.size }] : [];
    });
    const { source } = platform;
    const sourceAsset = source ? assets.find((a) => source.test(a.name)) : undefined;
    return { files, sourceUrl: sourceAsset?.browser_download_url ?? null };
};

export const versionOf = (release: Release | null): string =>
    (release?.tag_name || release?.name || '').replace(/^v/i, '');

export const formatSize = (bytes: number): string => {
    if (!bytes) return '';
    const mb = bytes / 1048576;
    return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
};

export const sideloadLinks = (sourceUrl: string): { altstore: string; sidestore: string; flarestore: string } => {
    const enc = encodeURIComponent(sourceUrl);
    return {
        altstore: `altstore://source?url=${enc}`,
        sidestore: `sidestore://source?url=${enc}`,
        flarestore: `flarestore://addRepo=${sourceUrl}`,
    };
};

export const detectPlatform = (
    ua: string = navigator.userAgent,
    touchPoints: number = navigator.maxTouchPoints || 0
): PlatformId | null => {
    const s = ua.toLowerCase();
    if (s.includes('android')) return 'android';
    if (/iphone|ipad|ipod/.test(s) || (s.includes('mac') && touchPoints > 1)) return 'ios';
    if (s.includes('windows')) return 'windows';
    if (s.includes('mac')) return 'macos';
    if (s.includes('linux') || s.includes('x11')) return 'linux';
    return null;
};

export const orderPlatforms = (mine: PlatformId | null): Platform[] => {
    const own = PLATFORMS.find((p) => p.id === mine);
    return own ? [own, ...PLATFORMS.filter((p) => p !== own)] : PLATFORMS;
};

export const fetchAllReleases = async (fetchImpl: typeof fetch = fetch): Promise<Record<RepoKey, Release | null>> => {
    const load = (repo: RepoKey) => fetchRelease(repo, fetchImpl).catch(() => null);
    const [mobile, desktop] = await Promise.all([load('mobile'), load('desktop')]);
    return { mobile, desktop };
};
