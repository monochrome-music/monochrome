/**
 * Standalone client-side SPA history navigation utility decoupled from route handlers.
 * Prevents circular dependencies between router configuration and page modules.
 *
 * @param {string} path Target application path
 */
export function navigate(path) {
    if (path === window.location.pathname) {
        return;
    }
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
}
