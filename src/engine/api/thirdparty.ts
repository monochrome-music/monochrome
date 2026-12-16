import { API_ROOT } from './http';
import { withPlaybackSession } from './session';

const LYRICS = ['/'];

const ROUTES: Record<string, { paths: string[]; open?: boolean }> = {
    'lrc.red': { paths: LYRICS },
    'lrclib.net': { paths: LYRICS },
    'api.spicylyrics.org': { paths: LYRICS },
    'unison.boidu.dev': { paths: LYRICS },
    'unison.betterlyrics.org': { paths: LYRICS },
    'lyricsplus.binimum.org': { paths: LYRICS },
    'lyrics-api.binimum.org': { paths: LYRICS },
    'lyricsplus.prjktla.workers.dev': { paths: LYRICS },
    'lyricsplus-seven.vercel.app': { paths: LYRICS },
    'lyrics-plus-backend.vercel.app': { paths: LYRICS },
    'fetch-genius.samidy.workers.dev': { paths: LYRICS },
    'link.binimum.org': { paths: ['/api/'] },
    'translate.googleapis.com': { paths: ['/translate_a/single'] },
    'api.spotify.com': { paths: ['/v1/search'] },
    'artists.artistgrid.cx': { paths: ['/artists.csv'], open: true },
    'trackerapi.artistgrid.cx': { paths: ['/sh/'], open: true },
    'api.github.com': { paths: ['/repos/monochrome-music/', '/repos/jaakkopasanen/AutoEq/'], open: true },
    'raw.githubusercontent.com': { paths: ['/jaakkopasanen/AutoEq/'], open: true },
    'cdn.jsdelivr.net': { paths: ['/gh/jaakkopasanen/AutoEq@'], open: true },
    'api.dicebear.com': { paths: ['/9.x/identicon/svg'], open: true },
};

const TOKEN_URL = 'https://flxgjwpkztgpdywkgckk.supabase.co/functions/v1/spotify-token';
const PROXY_ROOT = `${API_ROOT}/v2/x/`;

const rewrite = (url: URL): string | null => {
    const route = ROUTES[url.hostname];
    if (url.protocol !== 'https:' || !route || !route.paths.some((prefix) => url.pathname.startsWith(prefix))) return null;
    const proxied = `${PROXY_ROOT}${url.hostname}${url.pathname}${url.search}`;
    if (route.open) return proxied;
    const signed = withPlaybackSession(proxied);
    return signed === proxied ? null : signed;
};

export const proxiedUrl = (raw: string): string => {
    try {
        return rewrite(new URL(raw)) ?? raw;
    } catch {
        return raw;
    }
};

const target = (input: RequestInfo | URL, init?: RequestInit): string | null => {
    const request = input instanceof Request ? input : null;
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
    let url: URL;
    try {
        url = new URL(request?.url ?? String(input), location.href);
    } catch {
        return null;
    }
    if (method === 'POST' && url.href === TOKEN_URL) {
        const unsigned = `${PROXY_ROOT}${url.hostname}${url.pathname}`;
        const signed = withPlaybackSession(unsigned);
        return signed === unsigned ? null : signed;
    }
    return method === 'GET' ? rewrite(url) : null;
};

let installed = false;

export function installThirdPartyProxy() {
    if (installed || typeof window === 'undefined') return;
    installed = true;
    const base = window.fetch.bind(window);
    window.fetch = async (input, init) => {
        const proxied = target(input, init);
        if (!proxied) return base(input, init);
        const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
        const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
        try {
            const response = await base(proxied, { method, signal, credentials: 'omit' });
            if (response.headers.get('x-via') === 'mono') return response;
        } catch (error) {
            if (signal?.aborted) throw error;
        }
        return base(input, init);
    };
}
