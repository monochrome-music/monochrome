import { createToggleSetting } from './storageAccess.js';

export const donationPromptSettings = {
    STORAGE_KEY: 'donation-prompts-enabled',

    isEnabled() {
        try {
            const value = localStorage.getItem(this.STORAGE_KEY);
            return value === null ? true : value === 'true';
        } catch {
            return true;
        }
    },

    setEnabled(enabled) {
        localStorage.setItem(this.STORAGE_KEY, enabled ? 'true' : 'false');
    },
};

export const analyticsSettings = {
    ENABLED_KEY: 'analytics-enabled',
    ...createToggleSetting('analytics-enabled', true),
};

export const pwaUpdateSettings = {
    STORAGE_KEY: 'pwa-auto-update-enabled',

    isAutoUpdateEnabled() {
        try {
            // Default to true (auto-update) if not set
            return localStorage.getItem(this.STORAGE_KEY) !== 'false';
        } catch {
            return true;
        }
    },

    setAutoUpdateEnabled(enabled) {
        localStorage.setItem(this.STORAGE_KEY, enabled ? 'true' : 'false');
    },
};
