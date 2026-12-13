import { showNotification } from './notifications.js';
import { syncManager } from './accounts/pocketbase.js';
import { authManager } from './accounts/auth.js';
import { authApi } from './accounts/authApi.js';
import { navigate } from './navigation.js';
import { SVG_BIN, SVG_SQUARE_PEN } from './icons.js';
import { showAlertDialog, showConfirmDialog } from './ui/components/index.js';
import {
    sanitizeCssDeclarationValue,
    sanitizeFontFamily,
    sanitizeFontStylesheetUrl,
    sanitizeHttpUrl,
    sanitizeThemeCss,
} from './security.js';

const THEMES_PER_PAGE = 50;

/** Draws a small, isolated sample of the interface so a theme can be judged before it is applied. */
function renderThemePreview(host, css) {
    const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = `
        :host { display: block; }
        .preview { box-sizing: border-box; height: 100%; padding: 16px; display: grid; gap: 16px; align-content: start;
            background: var(--background); color: var(--foreground); font-family: var(--font-family, inherit); }
        .sample { display: grid; grid-template-columns: 56px 1fr; gap: 12px; align-items: center; padding: 12px;
            background: var(--card); color: var(--card-foreground, var(--foreground)); border-radius: var(--radius, 8px); }
        .cover { aspect-ratio: 1; background: var(--muted); border-radius: var(--radius, 8px); }
        .title { font-weight: 600; }
        .note { color: var(--muted-foreground); font-size: 14px; }
        .button { justify-self: start; padding: 10px 20px; border-radius: 999px; font-weight: 600;
            background: var(--primary); color: var(--primary-foreground, var(--background)); }
        ${sanitizeThemeCss(css).replace(/:root/g, ':host')}`;
    const sample = document.createElement('div');
    sample.className = 'preview';
    sample.innerHTML = `
        <div class="sample">
            <div class="cover"></div>
            <div><div class="title">Track Title</div><div class="note">Artist Name</div></div>
        </div>
        <div class="button">Play</div>`;
    root.replaceChildren(styleEl, sample);
}

const GENERIC_FONT_FAMILIES = [
    'serif',
    'sans-serif',
    'monospace',
    'cursive',
    'fantasy',
    'system-ui',
    'inter',
    'ibm plex mono',
    'roboto',
    'open sans',
    'lato',
    'montserrat',
    'poppins',
    'apple music',
    'sf pro display',
    'courier new',
    'times new roman',
    'arial',
    'helvetica',
    'verdana',
    'tahoma',
    'trebuchet ms',
    'impact',
    'gill sans',
];

export class ThemeStore {
    constructor() {
        this.pb = syncManager.pb;
        this.modal = document.getElementById('theme-store-modal');
        this.grid = document.getElementById('community-themes-grid');
        this.uploadForm = document.getElementById('theme-upload-form');
        this.searchInput = document.getElementById('theme-store-search');
        this.loadingIndicator = document.getElementById('theme-store-loading');
        this._isCheckingAuth = false;
        this.previewShadow = null;
        this.editingThemeId = null;
        this.init();
    }

    init() {
        document.getElementById('open-theme-store-btn')?.addEventListener('click', async () => {
            this.modal.classList.add('active');
            await this.loadThemes();
        });

        this.modal?.querySelector('.close-modal-btn')?.addEventListener('click', () => {
            this.modal.classList.remove('active');
        });

        const tabs = this.modal?.querySelectorAll('.search-tab');
        tabs?.forEach((tab) => {
            tab.addEventListener('click', async () => {
                tabs.forEach((t) => t.classList.remove('active'));
                this.modal.querySelectorAll('.search-tab-content').forEach((c) => c.classList.remove('active'));
                tab.classList.add('active');
                const contentId = tab.dataset.tab === 'browse' ? 'theme-store-browse' : 'theme-store-upload';
                document.getElementById(contentId)?.classList.add('active');
                if (tab.dataset.tab === 'upload') {
                    await this.checkAuth();
                } else {
                    this.resetEditState();
                }
            });
        });

        let debounceTimer;
        this.searchInput?.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => this.loadThemes(e.target.value), 300);
        });

        this.uploadForm?.addEventListener('submit', (e) => this.handleUpload(e));

        if (authManager) {
            authManager.onAuthStateChanged(async () => {
                if (this.modal.classList.contains('active')) {
                    await this.checkAuth();
                }
            });
        }

        document.getElementById('theme-store-login-btn')?.addEventListener('click', () => {
            this.modal.classList.remove('active');
            document.getElementById('email-auth-modal')?.classList.add('active');
        });

        document.getElementById('theme-upload-cancel-edit')?.addEventListener('click', () => {
            this.resetEditState();
        });

        this.setupEditorTools();

        document.getElementById('theme-details-back-btn')?.addEventListener('click', () => {
            this.closeThemeDetails();
        });

        this.applySavedTheme();
    }

    applySavedTheme() {
        const theme = localStorage.getItem('monochrome-theme');
        const css = localStorage.getItem('custom_theme_css');
        if (theme === 'custom' && css) {
            const metadataStr = localStorage.getItem('community-theme');
            let metadata = null;
            if (metadataStr) {
                try {
                    metadata = JSON.parse(metadataStr);
                } catch (e) {
                    console.warn(e);
                }
            }

            if (metadata) {
                this.applyTheme({
                    css: css,
                    id: metadata.id,
                    name: metadata.name,
                    authorName: metadata.author,
                });
            } else {
                this.applyTheme(css);
            }
        }
    }

    normalizeTheme(theme) {
        return {
            ...theme,
            authorName: theme.authorName || theme.author_name_snapshot,
            authorUrl: theme.authorUrl || theme.author_url,
        };
    }

    async loadThemes(query = '') {
        if (!this.grid) return;
        this.grid.innerHTML = '';
        this.loadingIndicator.style.display = 'block';

        let currentUserId = null;
        if (authManager.user) {
            try {
                const record = await syncManager._getUserRecord(authManager.user.$id);
                currentUserId = record?.id;
            } catch (e) {
                console.warn('Failed to resolve user ID for theme ownership check', e);
            }
        }

        try {
            const params = new URLSearchParams({ perPage: String(THEMES_PER_PAGE) });
            const queryLower = query.trim().toLowerCase();
            if (queryLower) params.set('q', queryLower);
            const result = await authApi(`/api/themes?${params.toString()}`);
            this.loadingIndicator.style.display = 'none';
            const items = (result.items || []).map((theme) => this.normalizeTheme(theme));
            const filteredItems = queryLower
                ? items.filter((theme) =>
                      `${theme.name || ''} ${theme.description || ''}`.toLowerCase().includes(queryLower)
                  )
                : items;
            if (filteredItems.length === 0) {
                this.grid.innerHTML = '<p class="placeholder-text">No Themes Match That Search.</p>';
                return;
            }
            filteredItems.forEach((theme) => {
                this.grid.appendChild(this.createThemeCard(theme, currentUserId));
            });
        } catch (err) {
            console.error('Failed to load themes:', err);
            this.loadingIndicator.style.display = 'none';
            this.grid.innerHTML =
                '<p class="placeholder-text">Themes Did Not Load. Check Your Connection and Reopen the Store.</p>';
        }
    }

    createThemeCard(theme, currentUserId) {
        const div = document.createElement('div');
        div.className = 'card theme-card';
        const author = this.getAuthor(theme);
        const isOwner = currentUserId && theme.author === currentUserId;

        div.innerHTML = `
            <div class="theme-card-preview" style="${this.extractPreviewStyles(theme.css)}" aria-hidden="true">
                <div class="theme-card-preview-line"></div>
                <div class="theme-card-preview-line"></div>
                <div class="theme-card-preview-line"></div>
            </div>
            <div class="card-info">
                <div class="card-text">
                    <h3 class="card-title"><button type="button" class="theme-open-btn">${this.escapeHtml(theme.name)}</button></h3>
                    <p class="card-subtitle">By ${this.escapeHtml(author.name)}</p>
                </div>
                ${
                    isOwner
                        ? `<button type="button" class="btn-icon edit-theme-btn" aria-label="Edit Theme" data-tooltip="Edit Theme">${SVG_SQUARE_PEN(18)}</button>
                           <button type="button" class="btn-icon delete-theme-btn" aria-label="Delete Theme" data-tooltip="Delete Theme">${SVG_BIN(18)}</button>`
                        : ''
                }
            </div>
        `;

        div.addEventListener('click', async (e) => {
            if (e.target.closest('.delete-theme-btn')) await this.deleteTheme(theme.id);
            else if (e.target.closest('.edit-theme-btn')) this.startEditTheme(theme);
            else this.openThemeDetails(theme);
        });

        return div;
    }

    getAuthor(theme) {
        const username = theme.expand?.author?.username;
        return {
            name: username || theme.expand?.author?.display_name || theme.authorName || 'Unknown',
            profilePath: username ? `/user/@${username}` : '',
            url: username ? '' : sanitizeHttpUrl(theme.authorUrl),
        };
    }

    async deleteTheme(themeId) {
        if (
            !(await showConfirmDialog({
                title: 'Delete Theme',
                message: 'Other People Will No Longer Find This Theme in the Store. This Cannot Be Undone.',
                confirmLabel: 'Delete Theme',
                isDanger: true,
            }))
        ) {
            return;
        }

        try {
            const fbUser = authManager.user;
            if (!fbUser) throw new Error('Not authenticated');

            await authApi(`/api/themes/${encodeURIComponent(themeId)}`, { method: 'DELETE' });
            showNotification('Theme Deleted', 'success');
            await this.loadThemes();
        } catch (err) {
            console.error('Failed to delete theme:', err);
            showNotification('The Theme Could Not Be Deleted. Sign In as Its Author and Try Again.', 'error');
        }
    }

    openThemeDetails(theme) {
        const detailsView = document.getElementById('theme-store-details');
        const browseView = document.getElementById('theme-store-browse');
        const tabs = this.modal.querySelector('.search-tabs');

        document.getElementById('theme-details-name').textContent = theme.name;

        const author = this.getAuthor(theme);
        const authorEl = document.getElementById('theme-details-author');
        authorEl.textContent = 'By ';
        if (author.profilePath || author.url) {
            const link = document.createElement('a');
            link.className = 'text-link';
            link.textContent = author.name;
            link.href = author.profilePath || author.url;
            if (author.profilePath) {
                link.addEventListener('click', (e) => {
                    e.preventDefault();
                    this.modal.classList.remove('active');
                    navigate(author.profilePath);
                });
            } else {
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
            }
            authorEl.append(link);
        } else {
            authorEl.append(author.name);
        }

        const formatDate = (value) => new Date(value).toLocaleDateString([], { dateStyle: 'medium' });
        document.getElementById('theme-details-created').textContent = formatDate(theme.created);
        document.getElementById('theme-details-updated').textContent = formatDate(theme.updated);
        document.getElementById('theme-details-installs').textContent = theme.installs || 0;
        document.getElementById('theme-details-desc').textContent = theme.description || '';

        document.getElementById('theme-details-apply-btn').onclick = () => {
            this.applyTheme(theme);
            this.modal.classList.remove('active');
        };

        renderThemePreview(document.getElementById('theme-details-preview-container'), theme.css);

        browseView.style.display = 'none';
        tabs.style.display = 'none';
        detailsView.style.display = '';
    }

    closeThemeDetails() {
        document.getElementById('theme-store-details').style.display = 'none';
        document.getElementById('theme-store-browse').style.display = '';
        this.modal.querySelector('.search-tabs').style.display = '';
    }

    extractPreviewStyles(css) {
        const safeCss = sanitizeThemeCss(css);
        const vars = ['--background', '--foreground', '--primary', '--card', '--border', '--muted-foreground'];
        let style = '';
        vars.forEach((v) => {
            const regex = new RegExp(`${v}\\s*:\\s*([^;\\n{}]+)`);
            const match = safeCss.match(regex);
            if (match) {
                const safeValue = sanitizeCssDeclarationValue(match[1]);
                if (safeValue) {
                    style += `${v}: ${this.escapeHtml(safeValue)}; `;
                }
            }
        });
        return style;
    }

    applyTheme(theme) {
        let css = theme.css;
        if (!css && typeof theme === 'string') {
            css = theme;
            theme = { name: 'Custom Theme', authorName: 'Unknown' };
        }
        css = sanitizeThemeCss(css);

        localStorage.setItem('custom_theme_css', css);
        localStorage.setItem('monochrome-theme', 'custom');

        const metadata = {
            id: theme.id,
            name: theme.name,
            author:
                theme.authorName || theme.expand?.author?.username || theme.expand?.author?.display_name || 'Unknown',
        };
        localStorage.setItem('community-theme', JSON.stringify(metadata));

        let styleEl = document.getElementById('custom-theme-style');
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'custom-theme-style';
            document.head.appendChild(styleEl);
        }

        const fontMatch = css.match(/--font-family:\s*([^;}]+)/);
        const urlMatch = css.match(/--font-url:\s*([^;}]+)/);

        if (fontMatch && fontMatch[1]) {
            const rawFont = fontMatch[1].split(',')[0].trim();
            const mainFont = sanitizeFontFamily(rawFont).replace(/['"]/g, '');

            const isPresetOrGeneric =
                !mainFont || GENERIC_FONT_FAMILIES.some((generic) => mainFont.toLowerCase() === generic);

            if (!isPresetOrGeneric) {
                const FONT_LINK_ID = 'monochrome-dynamic-font';
                let link = document.getElementById(FONT_LINK_ID);

                if (urlMatch && urlMatch[1]) {
                    const customUrl = sanitizeFontStylesheetUrl(urlMatch[1].trim().replace(/['"]/g, ''));
                    if (customUrl) {
                        let isGoogleFontsHost = false;
                        try {
                            const parsedUrl = new URL(customUrl);
                            isGoogleFontsHost = parsedUrl.hostname === 'fonts.googleapis.com';
                        } catch {
                            isGoogleFontsHost = false;
                        }

                        if (/\.css$/i.test(new URL(customUrl).pathname) || isGoogleFontsHost) {
                            if (!link) {
                                link = document.createElement('link');
                                link.id = FONT_LINK_ID;
                                link.rel = 'stylesheet';
                                link.crossOrigin = 'anonymous';
                                document.head.appendChild(link);
                            }
                            link.href = customUrl;
                        } else {
                            if (link) link.remove();
                            const fontFace = `
@font-face {
    font-family: '${mainFont}';
    src: url('${customUrl}');
    font-weight: 100 900;
    font-display: swap;
}
`;
                            css = fontFace + css;
                        }
                    }
                } else {
                    const encodedFamily = encodeURIComponent(mainFont);
                    const url = `https://fonts.googleapis.com/css2?family=${encodedFamily}:wght@100;200;300;400;500;600;700;800;900&display=swap`;

                    if (!link) {
                        link = document.createElement('link');
                        link.id = FONT_LINK_ID;
                        link.rel = 'stylesheet';
                        link.crossOrigin = 'anonymous';
                        document.head.appendChild(link);
                    }
                    link.href = url;
                }
            }
        }

        styleEl.textContent = css;

        const root = document.documentElement;
        ['background', 'foreground', 'primary', 'secondary', 'muted', 'border', 'highlight', 'font-family'].forEach(
            (key) => {
                root.style.removeProperty(`--${key}`);
            }
        );
        root.setAttribute('data-theme', 'custom');

        document.querySelectorAll('.theme-option').forEach((el) => {
            el.classList.remove('active');
            el.setAttribute('aria-pressed', 'false');
        });
        const customBtn = document.querySelector('[data-theme="custom"]');
        if (customBtn) {
            customBtn.classList.add('active');
            customBtn.setAttribute('aria-pressed', 'true');
        }

        // Force reflow to ensure theme changes are applied immediately
        document.documentElement.style.display = 'none';
        // eslint-disable-next-line @typescript-eslint/no-unused-expressions
        document.documentElement.offsetHeight;
        document.documentElement.style.display = '';

        window.dispatchEvent(new CustomEvent('theme-changed', { detail: { theme: 'custom' } }));
    }

    async checkAuth() {
        if (this._isCheckingAuth) return;
        this._isCheckingAuth = true;

        const isLoggedIn = !!authManager?.user;

        document.getElementById('theme-upload-auth-message').hidden = isLoggedIn;
        document.getElementById('theme-upload-form').hidden = !isLoggedIn;

        if (isLoggedIn) {
            try {
                // A Monochrome profile already links the author, so the website field is only for people without one
                const userData = await syncManager.getUserData();
                document.getElementById('theme-upload-website').closest('.form-field').hidden =
                    !!userData?.profile?.username;
            } catch (e) {
                console.warn('Failed to check profile for website input visibility', e);
            }
        }

        this._isCheckingAuth = false;
    }

    async handleUpload(e) {
        e.preventDefault();

        const name = document.getElementById('theme-upload-name').value;
        const desc = document.getElementById('theme-upload-desc').value;
        const css = document.getElementById('theme-upload-css').value;
        const website = document.getElementById('theme-upload-website').value;

        const fbUser = authManager?.user;
        if (!fbUser) {
            await this.checkAuth();
            return;
        }

        try {
            const dbUser = await syncManager._getUserRecord(fbUser.$id);
            if (!dbUser) {
                throw new Error('Your Account Record Was Not Found. Sign Out, Sign In, and Try Again.');
            }

            const userName = dbUser.username || dbUser.display_name || fbUser.email;

            const formData = {
                name,
                description: desc,
                css,
                author_name_snapshot: userName,
                author_url: website || '',
            };

            if (this.editingThemeId) {
                await authApi(`/api/themes/${encodeURIComponent(this.editingThemeId)}`, {
                    method: 'PATCH',
                    body: JSON.stringify(formData),
                });
                showNotification('Theme Updated', 'success');
            } else {
                await authApi('/api/themes', {
                    method: 'POST',
                    body: JSON.stringify(formData),
                });
                showNotification('Theme Uploaded', 'success');
            }

            this.resetEditState();

            this.togglePreview(false);

            this.modal.querySelector('[data-tab="browse"]').click();
            await this.loadThemes();
        } catch (err) {
            console.error('Upload failed:', err);
            console.error('Response data:', err.data);

            const fields = Object.entries(err.data?.data || {}).map(([key, value]) => `${key}: ${value.message}`);
            await showAlertDialog({
                title: 'Theme Not Uploaded',
                message: fields.length
                    ? `Fix These Fields and Try Again. ${fields.join(', ')}`
                    : `The Server Returned an Error. Try Again Later. ${err.message || err.data?.message || ''}`.trim(),
            });
        }
    }

    startEditTheme(theme) {
        this.editingThemeId = theme.id;

        const uploadTab = this.modal.querySelector('[data-tab="upload"]');
        if (uploadTab) uploadTab.click();

        document.getElementById('theme-upload-name').value = theme.name;
        document.getElementById('theme-upload-desc').value = theme.description || '';
        document.getElementById('theme-upload-website').value = theme.authorUrl || '';
        document.getElementById('theme-upload-css').value = theme.css;

        const submitBtn = document.getElementById('theme-upload-submit-btn');
        if (submitBtn) submitBtn.textContent = 'Update Theme';

        document.getElementById('theme-upload-cancel-edit').hidden = false;

        this.updatePreview();
    }

    resetEditState() {
        this.editingThemeId = null;
        document.getElementById('theme-upload-form')?.reset();

        const submitBtn = document.getElementById('theme-upload-submit-btn');
        if (submitBtn) submitBtn.textContent = 'Upload Theme';

        document.getElementById('theme-upload-cancel-edit').hidden = true;

        this.updatePreview();
    }

    escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    setupEditorTools() {
        const cssInput = document.getElementById('theme-upload-css');
        const insertTemplateBtn = document.getElementById('te-insert-template');

        const colorMap = {
            'te-bg-color': '--background',
            'te-fg-color': '--foreground',
            'te-primary-color': '--primary',
            'te-sec-color': '--secondary',
            'te-accent-color': '--highlight',
            'te-card-color': '--card',
            'te-border-color': '--border',
            'te-muted-color': '--muted-foreground',
        };

        Object.entries(colorMap).forEach(([id, variable]) => {
            document.getElementById(id)?.addEventListener('input', (e) => {
                this.updateCssVariable(cssInput, variable, e.target.value);
                this.updatePreview();
            });
        });

        const styleMap = {
            'te-font-family': '--font-family',
            'te-radius': '--radius',
        };

        Object.entries(styleMap).forEach(([id, variable]) => {
            document.getElementById(id)?.addEventListener('change', (e) => {
                if (e.target.value) {
                    this.updateCssVariable(cssInput, variable, e.target.value);
                    this.updatePreview();
                    e.target.value = '';
                }
            });
        });

        document.getElementById('te-font-custom')?.addEventListener('input', (e) => {
            this.updateCssVariable(cssInput, '--font-family', e.target.value);
            this.updatePreview();
        });

        insertTemplateBtn?.addEventListener('click', async () => {
            if (
                cssInput.value.trim() &&
                !(await showConfirmDialog({
                    title: 'Replace Your CSS',
                    message: 'The Starter Template Replaces Everything in the CSS Field.',
                    confirmLabel: 'Replace CSS',
                    isDanger: true,
                }))
            ) {
                return;
            }
            cssInput.value = `:root {
    /* Base Colors */
    --background: #0a0a0a;
    --foreground: #ededed;
    
    /* UI Elements */
    --card: #1a1a1a;
    --card-foreground: #ededed;
    --border: #2a2a2a;
    
    /* Accents */
    --primary: #3b82f6;
    --primary-foreground: #ffffff;
    --secondary: #2a2a2a;
    --secondary-foreground: #ededed;
    
    /* Text */
    --muted: #2a2a2a;
    --muted-foreground: #a0a0a0;
    
    /* Special */
    --highlight: #3b82f6;
    --ring: #3b82f6;
    --radius: 8px;
    --font-family: 'Inter', 'Noto Sans', 'Noto Sans SC', 'Noto Sans TC', 'Noto Sans HK', 'Noto Sans JP', 'Noto Sans KR', 'Noto Sans Hebrew', 'Noto Sans Arabic', 'Noto Sans Devanagari', 'Noto Sans Bengali', 'Noto Sans Thai', 'Noto Sans Tamil', 'Noto Sans Telugu', 'Noto Sans Gujarati', 'Noto Sans Kannada', 'Noto Sans Malayalam', 'Noto Sans Sinhala', 'Noto Sans Khmer', 'Noto Sans Lao', 'Noto Sans Myanmar', 'Noto Sans Georgian', 'Noto Sans Armenian', 'Noto Sans Ethiopic', system-ui, sans-serif;
    --font-size-scale: 100%;
}`;
            this.updatePreview();
        });

        document.getElementById('te-toggle-preview')?.addEventListener('click', () => this.togglePreview());

        cssInput?.addEventListener('input', () => this.updatePreview());
    }

    updateCssVariable(textarea, variable, value) {
        let css = textarea.value;
        const regex = new RegExp(`${variable}:\\s*[^;\\}]+(?:;|(?=\\}))`, 'g');
        const newLine = `${variable}: ${value};`;

        if (regex.test(css)) {
            css = css.replace(regex, newLine);
        } else {
            if (css.includes(':root {')) {
                css = css.replace(':root {', `:root {\n    ${newLine}`);
            } else {
                css += `\n:root {\n    ${newLine}\n}`;
            }
        }
        textarea.value = css;
    }

    togglePreview(isVisible = document.getElementById('theme-preview-window').hidden) {
        document.getElementById('theme-preview-window').hidden = !isVisible;
        const toggle = document.getElementById('te-toggle-preview');
        toggle.textContent = isVisible ? 'Close Preview' : 'Preview';
        toggle.setAttribute('aria-pressed', String(isVisible));
        this.updatePreview();
    }

    updatePreview() {
        const host = document.getElementById('theme-preview-window');
        if (!host.hidden) renderThemePreview(host, document.getElementById('theme-upload-css').value);
    }
}
