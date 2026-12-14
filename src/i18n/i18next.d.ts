import 'i18next';
import type common from './locales/en/common.json';
import type settings from './locales/en/settings.json';
import type shell from './locales/en/shell.json';
import type engine from './locales/en/engine.json';
import type player from './locales/en/player.json';
import type party from './locales/en/party.json';
import type shared from './locales/en/shared.json';
import type library from './locales/en/library.json';
import type catalog from './locales/en/catalog.json';
import type account from './locales/en/account.json';

declare module 'i18next' {
    interface CustomTypeOptions {
        defaultNS: 'translation';
        returnNull: false;
        resources: {
            translation: {
                common: typeof common;
                settings: typeof settings;
                shell: typeof shell;
                engine: typeof engine;
                player: typeof player;
                party: typeof party;
                shared: typeof shared;
                library: typeof library;
                catalog: typeof catalog;
                account: typeof account;
            };
        };
    }
}
