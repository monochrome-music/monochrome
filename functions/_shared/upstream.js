const UPSTREAM_TIMEOUT_MS = 8000;

/**
 * Fetches from another service and gives up after eight seconds, so that a stalled one cannot hold a preview open.
 *
 * @param {string | URL} url
 * @param {RequestInit} [init]
 * @returns {Promise<Response>}
 */
export function fetchUpstream(url, init = {}) {
    return fetch(url, { ...init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) });
}
