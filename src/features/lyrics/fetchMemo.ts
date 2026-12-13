const HOSTS = new Set([
    'lrc.red',
    'lrclib.net',
    'link.binimum.org',
    'api.spicylyrics.org',
    'unison.boidu.dev',
    'unison.betterlyrics.org',
    'lyricsplus.binimum.org',
    'lyrics-api.binimum.org',
    'lyricsplus.prjktla.workers.dev',
    'lyricsplus-seven.vercel.app',
    'lyrics-plus-backend.vercel.app',
    'fetch-genius.samidy.workers.dev',
]);
const MAX_ENTRIES = 120;

interface Snapshot {
    body: ArrayBuffer;
    init: ResponseInit;
}

const memo = new Map<string, Promise<Snapshot>>();

const snapshot = async (response: Response): Promise<Snapshot> => ({
    body: await response.arrayBuffer(),
    init: { status: response.status, statusText: response.statusText, headers: response.headers },
});

const memoKey = (input: RequestInfo | URL, init?: RequestInit): string | null => {
    const request = input instanceof Request ? input : null;
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
    if (method !== 'GET') return null;
    const url = new URL(request?.url ?? String(input), location.href);
    return HOSTS.has(url.hostname) ? url.href : null;
};

const withSignal = <T>(promise: Promise<T>, signal: AbortSignal | null | undefined): Promise<T> => {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(signal.reason);
    return new Promise<T>((resolve, reject) => {
        const abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
        promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
};

let installed = false;

export function installLyricsFetchMemo() {
    if (installed) return;
    installed = true;
    const base = window.fetch.bind(window);
    window.fetch = (input, init) => {
        const key = memoKey(input, init);
        if (!key) return base(input, init);
        let pending = memo.get(key);
        if (!pending) {
            pending = base(key, { headers: init?.headers }).then(snapshot);
            memo.set(key, pending);
            pending.catch(() => memo.delete(key));
            if (memo.size > MAX_ENTRIES) memo.delete(memo.keys().next().value ?? '');
        }
        const signal = init?.signal ?? (input instanceof Request ? input.signal : null);
        return withSignal(pending, signal).then(
            ({ body, init: responseInit }) => new Response(body.slice(0), responseInit)
        );
    };
}
