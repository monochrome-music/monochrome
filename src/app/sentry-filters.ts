import type { ErrorEvent } from '@sentry/browser';

const INJECTION_NOISE_PATTERNS = [
    /\.wasm\.wasm/,
    /opiumbest|opium\.best|unpkg\.com\/opium/,
    /scramjet/,
    /unreachable: e\.data !== MessagePort|MessagePort/,
    /dead object/,
    /registerSW is not defined|Can't find variable: registerSW/,
    /attachShadow|observeAttachShadow|Permission denied to access property "Element"/,
    /The operation is insecure/,
    /className\.includes is not a function/,
    /CreateListFromArrayLike/,
    /window\.__TAURI__|reading 'core'/,
    /Unexpected (token|identifier|end of input)|Invalid or unexpected token|'h' has already been declared/,
    /authManager\.updateUI is not a function/,
    /getTrackStreamUrl|UIRenderer is not defined|NowPlayingBar is not defined/,
    /document is not defined/,
    /onLongParse/,
    /canvas-lms|instructure|degloved|hotelconsuladoinn|jtlanguage|if-it-runs-ship-it\.lol|hpsschools|gas\.education|myonlineportal|chanka\.com|ayresinn|nanobit/,
    /\/classes\/math\//,
    /undefined is not an object|Navigator\.prototype/,
    /n\.target\.matches is not a function|^l is not a function$|reading 'M_ID'/,
    /Failed to start the audio device|The operation is not supported\./,
    /AbortError|TimeoutError|signal is aborted without reason|signal timed out|Fetch is aborted|The operation was aborted\./,
    /DecompressionStream is not defined/,
    /Can't find variable: [a-z]$/,
    /\.entries\.at is not a function/,
    /can't redefine non-configurable property "userAgent"|Cannot redefine property: userAgent/,
    /Can't find variable: __firefox__/,
    /Maximum call stack size exceeded\./,
    /NS_ERROR_FAILURE: No error message/,
    /Invalid call to runtime\.sendMessage\(\)\. Tab not found/,
    /Can't find variable: indexedDB/,
    /doesn't provide an export named/,
    /TransactionInactiveError/,
];

export const IGNORE_ERRORS = [
    'Nothing to reset found for provided container',
    /\[Cloudflare Turnstile\] Error: \d+/,
    /TurnstileError:.*Turnstile/,
    /QuotaExceededError/,
    /Access is denied for this document/,
    /Encountered full disk while opening backing store/,
    /NoModificationAllowedError/,
    /NotFoundError: A requested file or directory could not be found/,
    /UnknownError: (Unable to open database|Unable to establish IDB|Database deleted by request|Connection to Indexed Database|Internal error|Attempt to get)/,
    /NotFoundError: Failed to execute 'transaction' on 'IDBDatabase'/,
    /InvalidStateError: A mutation operation was attempted on a database that did not allow mutations/,
    /Out of memory/,
    /SecurityError: Failed to read the 'localStorage' property from 'Window'/,
    /Could not resolve stream URL for track ID/,
    /Failed to fetch dynamically imported module/,
    /error loading dynamically imported module/,
    /^Importing a module script failed\.$/,
    /'text\/html' is not a valid JavaScript MIME type/,
    /AbortError|TimeoutError|signal is aborted without reason|signal timed out|Fetch is aborted|The operation was aborted\./,
    /Failed to fetch \(lyrics/i,
    /lyricsplus|lyrics-api\.binimum|lyrics-storage\.binimum|unison\.boidu\.dev/,
    /Failed to fetch \((tracks\.monochrome\.st|dzr\.|tabs-vs-spaces\.wtf|canine\.tools|trends\.artistgrid\.cx|aoty\.|127\.0\.0\.1)/i,
    /^Failed to fetch\([^)]*\)$/,
    /^TypeError: Failed to fetch$/,
    /^TypeError: Load failed$/,
    /NetworkError when attempting to fetch resource/,
    /Error invoking \w+: Java/,
    /Error invoking postMessage:/,
    /Java exception was raised during method invocation/,
    /sendDataToNative/,
    /Window message "chrome: call method" timed out/,
    /WKWebView API client did not respond to this postMessage/,
    /\.target\.closest is not a function/,
    /Invalid call to runtime\.sendMessage\(\)\. Tab not found/,
    /The element has no supported sources/,
    /The media resource indicated by the src attribute or assigned media provider object was not suitable/,
    /AudioParam\.value setter/,
    /Can't find variable: __firefox__/,
    /NS_ERROR_FAILURE/,
    /DecompressionStream is not defined/,
    /Maximum call stack size exceeded\./,
    /can't redefine non-configurable property "userAgent"|Cannot redefine property: userAgent/,
    /Log Message: uncaught exception: undefined/,
    /Non-Error promise rejection captured with value: undefined/,
    /Can't find variable: indexedDB/,
    /doesn't provide an export named/,
    /TransactionInactiveError/,
    /InvalidStateError: A mutation operation was attempted/,
];

const isForeignOrigin = (filename: string | undefined): boolean => {
    if (!filename || /^(\/|blob:|data:)/.test(filename)) return false;
    try {
        const { origin } = new URL(filename);
        return !(origin === location.origin || origin.endsWith('.edideaur.works') || origin.includes('localhost'));
    } catch {
        return false;
    }
};

export const isInjectionNoise = (event: ErrorEvent): boolean => {
    const values = event.exception?.values ?? [];
    if (values.some((value) => isForeignOrigin(value.stacktrace?.frames?.[0]?.filename))) return true;
    const text = [
        event.message ?? '',
        values.map((value) => value.value ?? '').join('\n'),
        values
            .map((value) => (value.stacktrace?.frames ?? []).map((frame) => frame.filename ?? '').join('\n'))
            .join('\n'),
    ].join('\n');
    return INJECTION_NOISE_PATTERNS.some((pattern) => pattern.test(text));
};
