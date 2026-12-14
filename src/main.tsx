import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { boot } from './app/boot';
import { initSentry } from './app/sentry';
import { runSettingsMigrations, SETTINGS } from './engine/storage/settings-schema';
import { subscribeSetting } from './engine/storage/settings';
import { initI18n, setLanguage } from './i18n';
import { getSettingValue } from './stores/settings';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/themes.css';
import './styles/global.css';

initSentry();
runSettingsMigrations();
boot();

const root = document.getElementById('root');

subscribeSetting(SETTINGS.language, (value) => void setLanguage(value));

void initI18n(getSettingValue('language'))
    .catch(() => undefined)
    .finally(() => {
        if (!root) return;
        createRoot(root).render(
            <StrictMode>
                <App />
            </StrictMode>
        );
    });
