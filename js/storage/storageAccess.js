export function readBoolStorage(key, defaultValue = false) {
    try {
        const val = localStorage.getItem(key);
        return val === null ? defaultValue : val === 'true';
    } catch {
        return defaultValue;
    }
}

export function writeBoolStorage(key, enabled) {
    localStorage.setItem(key, enabled ? 'true' : 'false');
}

export function readStringStorage(key, fallback = '') {
    try {
        return localStorage.getItem(key) || fallback;
    } catch {
        return fallback;
    }
}

export function createToggleSetting(storageKey, defaultValue = false) {
    return {
        STORAGE_KEY: storageKey,
        isEnabled() {
            return readBoolStorage(this.STORAGE_KEY, defaultValue);
        },
        setEnabled(enabled) {
            writeBoolStorage(this.STORAGE_KEY, enabled);
        },
    };
}
