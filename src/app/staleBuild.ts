const RELOADED_AT = 'stale-build-reloaded-at';
const RELOAD_AGAIN_AFTER_MS = 60_000;
const UPDATE_WAIT_MS = 4000;

const MISSING_FILE =
    /dynamically imported module|Importing a module script failed|valid JavaScript MIME type|Unable to preload CSS/i;

/** A page's code or styles could not be loaded, usually because a newer version replaced them. */
export const isMissingFile = (error: Error): boolean => navigator.onLine && MISSING_FILE.test(error.message);

export const reloadForUpdate = async (): Promise<void> => {
    const update = navigator.serviceWorker?.getRegistration().then((registration) => registration?.update());
    await Promise.race([
        Promise.resolve(update).catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, UPDATE_WAIT_MS)),
    ]);
    window.location.reload();
};

/** True once a minute at most, so a file that stays missing cannot cause a reload loop. */
export const claimAutoReload = (now = Date.now()): boolean => {
    try {
        if (now - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < RELOAD_AGAIN_AFTER_MS) return false;
        sessionStorage.setItem(RELOADED_AT, String(now));
        return true;
    } catch {
        return false;
    }
};
