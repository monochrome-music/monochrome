import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { boot } from './app/boot';
import { initSentry } from './app/sentry';
import { runSettingsMigrations } from './engine/storage/settings-schema';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/themes.css';
import './styles/global.css';

initSentry();
runSettingsMigrations();
boot();

const root = document.getElementById('root');

if (root) {
    createRoot(root).render(
        <StrictMode>
            <App />
        </StrictMode>
    );
}
