let activePresenter = null;

/**
 * Registers the UI presenter instance used by Player without introducing a circular module import.
 *
 * @param {object} presenter UIRenderer-compatible presenter
 */
export function registerPlayerPresenter(presenter) {
    activePresenter = presenter;
}

/**
 * Returns the registered UI presenter instance, or null before UI initialization.
 *
 * @returns {object | null}
 */
export function getPlayerPresenter() {
    return activePresenter;
}
