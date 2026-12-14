import { showNotification } from '../../notifications.js';
import { areListeningPartiesDisabled, partyManager } from '../../listening-party.js';
import { navigate } from '../../navigation.js';
import { authManager } from '../../accounts/auth.js';
import { AUTH_BASE_URL } from '../../accounts/config.js';
import { escapeHtml } from '../../utils.js';
import { SVG_USER, SVG_TRASH } from '../../icons.js';
import {
    renderUnreleasedPage as renderUnreleasedTrackerPage,
    renderTrackerArtistPage as renderTrackerArtistContent,
    renderTrackerProjectPage as renderTrackerProjectContent,
    renderTrackerTrackPage as renderTrackerTrackContent,
} from '../../tracker.js';
import {
    isBlockedTrackerProject as _isBlockedTrackerProject,
    isBlockedTrackerTrack as _isBlockedTrackerTrack,
} from '../../content-filter.ts';

/** Parties, unreleased, account recovery, More, donation, and server list pages. */
export const systemPages = {
    setupCryptoCopy() {
        const list = document.getElementById('donate-crypto-list');
        if (!list || list.dataset.copyBound === 'true') return;
        list.dataset.copyBound = 'true';

        list.addEventListener('click', async (e) => {
            const wallet = e.target.closest('.crypto-wallet');
            if (!wallet) return;
            const address = wallet.dataset.address;
            if (!address) return;
            try {
                await navigator.clipboard.writeText(address);
                showNotification(`Copied ${wallet.dataset.label || ''} Address`);
            } catch (error) {
                console.error('Failed to copy wallet address:', error);
                showNotification('Could Not Copy the Address. Select It and Copy It Manually.', 'error');
            }
        });
    },

    async renderPartiesPage() {
        await this.showPage('parties');
        const authRequired = document.getElementById('parties-auth-required');
        const hostControls = document.getElementById('parties-host-controls');
        const disabledNotice = document.getElementById('parties-disabled-notice');
        const activeParty = document.getElementById('parties-active-party');
        const returnBtn = document.getElementById('parties-return-btn');

        const authServerAvailable = await this.checkPartiesServerAvailable();
        if (areListeningPartiesDisabled() || !authServerAvailable) {
            if (disabledNotice) disabledNotice.style.display = '';
            if (hostControls) hostControls.style.display = 'none';
            if (authRequired) authRequired.style.display = 'none';
            if (activeParty) activeParty.style.display = 'none';
            return;
        }

        if (disabledNotice) disabledNotice.style.display = 'none';
        if (partyManager.currentParty?.id) {
            if (activeParty) activeParty.style.display = '';
            if (hostControls) hostControls.style.display = 'none';
            if (authRequired) authRequired.style.display = 'none';
            if (returnBtn) returnBtn.onclick = () => navigate(`/party/${partyManager.currentParty.id}`);
            return;
        }

        if (activeParty) activeParty.style.display = 'none';
        if (hostControls) hostControls.style.display = '';
        if (authRequired) authRequired.style.display = authManager.user ? 'none' : '';
    },

    async checkPartiesServerAvailable() {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        try {
            const response = await fetch(`${AUTH_BASE_URL}/health`, {
                credentials: 'include',
                cache: 'no-store',
                signal: controller.signal,
            });
            return response.ok;
        } catch (_e) {
            return false;
        } finally {
            clearTimeout(timeout);
        }
    },

    async renderResetPasswordPage() {
        await this.showPage('reset-password');
        const form = document.getElementById('reset-password-form');
        const errorEl = document.getElementById('reset-password-error');
        const successEl = document.getElementById('reset-password-success');
        const btn = document.getElementById('reset-password-submit-btn');
        const btnText = document.getElementById('reset-password-btn-text');
        const spinner = document.getElementById('reset-password-btn-spinner');
        const passwordInput = document.getElementById('reset-password-input');
        const confirmInput = document.getElementById('reset-password-confirm');

        if (!form) return;

        const params = new URLSearchParams(window.location.search);
        const token = params.get('token');

        if (!token) {
            errorEl.textContent = 'This Reset Link Is Invalid. Request a New One from the Account Page.';
            errorEl.style.display = 'block';
            form.style.display = 'none';
            return;
        }

        form.onsubmit = async (e) => {
            e.preventDefault();
            errorEl.style.display = 'none';
            successEl.style.display = 'none';

            const password = passwordInput.value;
            const confirm = confirmInput.value;

            if (password !== confirm) {
                errorEl.textContent = 'The Passwords Do Not Match. Enter the Same Password Twice.';
                errorEl.style.display = 'block';
                return;
            }

            try {
                btn.disabled = true;
                btnText.style.display = 'none';
                spinner.style.display = 'block';

                await authManager.resetPassword(token, password, confirm);

                successEl.textContent = 'Password Reset. You Can Sign In Now.';
                successEl.style.display = 'block';
                form.style.display = 'none';

                setTimeout(() => {
                    const authModal = document.getElementById('email-auth-modal');
                    if (authModal) {
                        authModal.classList.add('active');
                    }
                }, 2000);
            } catch (error) {
                errorEl.textContent = error.message || 'Could Not Reset the Password. Try Again.';
                errorEl.style.display = 'block';
            } finally {
                btn.disabled = false;
                btnText.style.display = 'inline';
                spinner.style.display = 'none';
            }
        };
    },

    async renderPartyDetailPage(id) {
        await this.showPage('party-detail');
        await partyManager.joinParty(id);
    },

    async renderMePage() {
        await this.showPage('me');
        const nameEl = document.getElementById('me-hub-name');
        const subtitleEl = document.getElementById('me-hub-subtitle');
        const avatarEl = document.getElementById('me-hub-avatar');
        const user = authManager?.user;

        nameEl.textContent = user ? user.name || user.username || 'Account' : 'Account';
        subtitleEl.textContent = user ? user.email || 'Signed In' : 'Sign In to Sync Your Library';
        avatarEl.innerHTML = user?.avatar
            ? `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${escapeHtml(user.avatar)}" alt="">`
            : SVG_USER(20);
    },

    async renderUnreleasedPage() {
        await this.showPage('unreleased');
        await renderUnreleasedTrackerPage(document.getElementById('unreleased-content'), this);
    },

    async renderTrackerArtistPage(sheetId) {
        await this.showPage('tracker-artist');
        await renderTrackerArtistContent(sheetId, document.getElementById('tracker-artist-projects-container'), this);
    },

    async renderTrackerProjectPage(sheetId, projectName) {
        if (_isBlockedTrackerProject(sheetId, projectName)) {
            await this.renderUnavailablePage();
            return;
        }
        await this.showPage('tracker-project');
        await renderTrackerProjectContent(sheetId, projectName, this);
    },

    async renderTrackerTrackPage(trackId) {
        if (_isBlockedTrackerTrack(trackId)) {
            await this.renderUnavailablePage();
            return;
        }
        await this.showPage('tracker-project');
        await renderTrackerTrackContent(trackId, this);
    },

    renderApiSettings() {
        const container = document.getElementById('api-instance-list');
        Promise.allSettled([this.api.settings.getInstances('api'), this.api.settings.getInstances('streaming')])
            .then((results) => {
                const apiInstances = results[0].status === 'fulfilled' ? results[0].value : [];
                const streamingInstances = results[1].status === 'fulfilled' ? results[1].value : [];
                const renderGroup = (instances, type) => {
                    const groupLabels = {
                        api: 'Catalog',
                        streaming: 'Streaming',
                    };

                    const listHtml = (instances || [])
                        .map((instance, index) => {
                            const isObject = instance && typeof instance === 'object';
                            const instanceUrl = isObject ? instance.url || '' : String(instance || '');
                            const instanceName = isObject
                                ? instance.name || instance.displayName || instance.id || instanceUrl
                                : instanceUrl;
                            const instanceVersion = isObject && instance.version ? String(instance.version) : '';
                            const isUser = isObject && instance.isUser;
                            const safeName = escapeHtml(instanceName || 'Unknown Server');
                            const safeUrl = escapeHtml(instanceUrl || '');
                            const safeVersion = escapeHtml(instanceVersion);

                            return `
                        <li class="instance-item" data-index="${index}" data-type="${type}" data-url="${safeUrl}">
                            <div class="instance-text">
                                <div class="instance-url">${safeName}${isUser ? ' <span class="badge">Custom</span>' : ''}</div>
                                ${safeUrl && safeUrl !== safeName ? `<div class="instance-detail">${safeUrl}</div>` : ''}
                                ${safeVersion ? `<div class="instance-detail">Version ${safeVersion}</div>` : ''}
                            </div>
                            <div class="controls">
                                ${
                                    isUser
                                        ? `<button type="button" class="btn-icon delete-instance" aria-label="Remove Server" data-tooltip="Remove Server">${SVG_TRASH(20)}</button>`
                                        : ''
                                }
                            </div>
                        </li>
                    `;
                        })
                        .join('');

                    return `
                    <li class="instance-group">
                        <h3 class="instance-group-title">${groupLabels[type]}</h3>
                        <button type="button" class="btn-secondary add-instance" data-type="${type}">Add Server</button>
                    </li>
                    ${listHtml}
                `;
                };

                container.innerHTML =
                    renderGroup(apiInstances, 'api') +
                    (streamingInstances && streamingInstances.length > 0
                        ? renderGroup(streamingInstances, 'streaming')
                        : '');

                const stats = this.api.getCacheStats();
                const cacheInfo = document.getElementById('cache-info');
                if (cacheInfo) {
                    cacheInfo.textContent = `${stats.memoryEntries} of ${stats.maxSize} Entries Cached`;
                }
            })
            .catch(console.error);
    },
};
