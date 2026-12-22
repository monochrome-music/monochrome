// js/settings/accountAndScrobbling.js
import { showNotification } from '../notifications.js';
import {
    lastFMStorage,
    listenBrainzSettings,
    sonosphereSettings,
    malojaSettings,
    libreFmSettings,
    devModeSettings,
} from '../storage.js';
import { authManager } from '../accounts/auth.js';
import { showConfirmDialog } from '../ui/components/index.js';
import { sanitizeHttpUrl } from '../security.js';
import { setButtonLabel } from '../buttonLabel.js';

export function initializeAccountAndScrobblingSettings({ scrobbler }) {
    // Initialize account system UI & Settings
    authManager.updateUI?.(authManager.user ?? null);

    // ========================================
    // Dev Mode
    // ========================================
    const devModeToggle = document.getElementById('dev-mode-toggle');
    const devModeUrlSetting = document.getElementById('dev-mode-url-setting');
    const devModeUrlInput = document.getElementById('dev-mode-url-input');

    function updateDevModeUI() {
        if (devModeToggle) devModeToggle.checked = devModeSettings.isEnabled();
        if (devModeUrlSetting) devModeUrlSetting.style.display = devModeSettings.isEnabled() ? '' : 'none';
        if (devModeUrlInput) devModeUrlInput.value = devModeSettings.getUrl();
    }

    updateDevModeUI();

    if (devModeToggle) {
        devModeToggle.addEventListener('change', (e) => {
            devModeSettings.setEnabled(e.target.checked);
            updateDevModeUI();
        });
    }

    if (devModeUrlInput) {
        devModeUrlInput.addEventListener('change', (e) => {
            devModeSettings.setUrl(e.target.value.trim());
        });
    }

    // ========================================
    // Server Disruption Banner
    // ========================================
    // Email Auth UI Logic
    const toggleEmailBtn = document.getElementById('toggle-email-auth-btn');
    const authModalCloseBtn = document.getElementById('email-auth-modal-close');
    const authModal = document.getElementById('email-auth-modal');
    const emailInput = document.getElementById('auth-email');
    const passwordInput = document.getElementById('auth-password');
    const signInBtn = document.getElementById('email-signin-btn');
    const signUpBtn = document.getElementById('email-signup-btn');
    const resetPasswordBtn = document.getElementById('reset-password-btn');

    const authForm = document.getElementById('email-auth-form');
    const verifyForm = document.getElementById('email-verify-form');
    const verifyAddress = document.getElementById('email-verify-address');
    const codeInput = document.getElementById('auth-code');
    const verifyError = document.getElementById('email-verify-error');
    const verifyBtn = document.getElementById('email-verify-btn');
    const resendBtn = document.getElementById('email-verify-resend');
    const authTitle = authModal?.querySelector('.modal-title');
    const defaultAuthTitle = authTitle?.textContent || 'Continue with Email';
    let pendingVerification = null;
    let resendTimer = null;

    const setVerifyError = (message) => {
        if (!verifyError) return;
        verifyError.textContent = message || '';
        verifyError.hidden = !message;
    };

    const startResendCooldown = () => {
        if (!resendBtn) return;
        clearInterval(resendTimer);
        let left = 60;
        const tick = () => {
            resendBtn.disabled = left > 0;
            resendBtn.textContent = left > 0 ? `Send a New Code (${left}s)` : 'Send a New Code';
            if (left-- <= 0) clearInterval(resendTimer);
        };
        tick();
        resendTimer = setInterval(tick, 1000);
    };

    const showVerification = (email, password) => {
        if (!authForm || !verifyForm) return;
        pendingVerification = { email, password };
        authForm.hidden = true;
        verifyForm.hidden = false;
        if (verifyAddress) verifyAddress.textContent = email;
        if (authTitle) authTitle.textContent = 'Check Your Email';
        if (codeInput) {
            codeInput.value = '';
            codeInput.focus();
        }
        setVerifyError('');
        startResendCooldown();
    };

    const resetAuthModal = () => {
        pendingVerification = null;
        clearInterval(resendTimer);
        if (authForm) authForm.hidden = false;
        if (verifyForm) verifyForm.hidden = true;
        if (authTitle) authTitle.textContent = defaultAuthTitle;
        setVerifyError('');
    };

    const finishEmailAuth = () => {
        authModal?.classList.remove('active');
        if (emailInput) emailInput.value = '';
        if (passwordInput) passwordInput.value = '';
        resetAuthModal();
    };

    if (toggleEmailBtn && authModal) {
        toggleEmailBtn.addEventListener('click', () => {
            resetAuthModal();
            authModal.classList.add('active');
        });
    }

    if (authModal) {
        const closeAuthModal = () => {
            authModal.classList.remove('active');
            resetAuthModal();
        };
        authModalCloseBtn?.addEventListener('click', closeAuthModal);
        authModal.querySelector('.modal-overlay')?.addEventListener('click', closeAuthModal);
    }

    const emailAuth = (action) => async () => {
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        if (!email || !password) {
            showNotification('Enter Your Email and Password.', 'error');
            return;
        }
        try {
            await action(email, password);
            finishEmailAuth();
        } catch (error) {
            if (error?.code === 'EMAIL_NOT_VERIFIED') showVerification(email, password);
        }
    };

    signInBtn?.addEventListener(
        'click',
        emailAuth((email, password) => authManager.signInWithEmail(email, password))
    );
    signUpBtn?.addEventListener(
        'click',
        emailAuth((email, password) => authManager.signUpWithEmail(email, password))
    );

    const submitCode = async () => {
        if (!pendingVerification || verifyBtn?.disabled) return;
        const code = codeInput?.value.replace(/\D/g, '') || '';
        if (code.length !== 6) {
            setVerifyError('Enter the 6-Digit Code.');
            return;
        }
        setVerifyError('');
        if (verifyBtn) verifyBtn.disabled = true;
        try {
            await authManager.verifyEmailCode(pendingVerification.email, pendingVerification.password, code);
            finishEmailAuth();
        } catch (error) {
            setVerifyError(error.message);
            codeInput?.select();
        } finally {
            if (verifyBtn) verifyBtn.disabled = false;
        }
    };

    verifyBtn?.addEventListener('click', submitCode);
    codeInput?.addEventListener('input', () => {
        const digits = codeInput.value.replace(/\D/g, '').slice(0, 6);
        if (codeInput.value !== digits) codeInput.value = digits;
        if (digits.length === 6) void submitCode();
    });

    resendBtn?.addEventListener('click', async () => {
        if (!pendingVerification) return;
        const { email, password } = pendingVerification;
        try {
            await authManager.signInWithEmail(email, password);
            finishEmailAuth();
        } catch (error) {
            if (error?.code === 'EMAIL_NOT_VERIFIED') {
                setVerifyError('');
                startResendCooldown();
            } else {
                resetAuthModal();
            }
        }
    });

    document.getElementById('email-verify-back')?.addEventListener('click', resetAuthModal);

    if (resetPasswordBtn) {
        resetPasswordBtn.addEventListener('click', async () => {
            const email = emailInput.value;
            if (!email) {
                showNotification('Enter Your Email First, Then Select Reset Password.', 'info');
                return;
            }
            try {
                await authManager.sendPasswordReset(email);
            } catch {
                /* ignore */
            }
        });
    }

    const lastfmConnectBtn = document.getElementById('lastfm-connect-btn');
    const lastfmStatus = document.getElementById('lastfm-status');
    const lastfmToggle = document.getElementById('lastfm-toggle');
    const lastfmToggleSetting = document.getElementById('lastfm-toggle-setting');
    const lastfmLoveToggle = document.getElementById('lastfm-love-toggle');
    const lastfmLoveSetting = document.getElementById('lastfm-love-setting');
    const lastfmCustomCredsToggle = document.getElementById('lastfm-custom-creds-toggle');
    const lastfmCustomCredsToggleSetting = document.getElementById('lastfm-custom-creds-toggle-setting');
    const lastfmCustomCredsSetting = document.getElementById('lastfm-custom-creds-setting');
    const lastfmCustomApiKey = document.getElementById('lastfm-custom-api-key');
    const lastfmCustomApiSecret = document.getElementById('lastfm-custom-api-secret');
    const lastfmSaveCustomCreds = document.getElementById('lastfm-save-custom-creds');
    const lastfmClearCustomCreds = document.getElementById('lastfm-clear-custom-creds');
    const lastfmCredentialAuth = document.getElementById('lastfm-credential-auth');
    const lastfmCredentialForm = document.getElementById('lastfm-credential-form');
    const lastfmUsernameInput = document.getElementById('lastfm-username');
    const lastfmPasswordInput = document.getElementById('lastfm-password');
    const lastfmLoginCredentialsBtn = document.getElementById('lastfm-login-credentials');
    const lastfmUseOAuthBtn = document.getElementById('lastfm-use-oauth');

    function updateLastFMUI() {
        if (scrobbler.lastfm.isAuthenticated()) {
            lastfmStatus.textContent = `Connected as ${scrobbler.lastfm.username}`;
            setButtonLabel(lastfmConnectBtn, 'Disconnect');
            lastfmConnectBtn.classList.add('danger');
            lastfmToggleSetting.style.display = 'flex';
            lastfmLoveSetting.style.display = 'flex';
            lastfmToggle.checked = lastFMStorage.isEnabled();
            lastfmLoveToggle.checked = lastFMStorage.shouldLoveOnLike();
            lastfmCustomCredsToggleSetting.style.display = 'flex';
            lastfmCustomCredsToggle.checked = lastFMStorage.useCustomCredentials();
            updateCustomCredsUI();
            hideCredentialAuth();
        } else {
            lastfmStatus.textContent = 'Connect Your Last.fm Account to Scrobble Tracks';
            setButtonLabel(lastfmConnectBtn, 'Connect Last.fm');
            lastfmConnectBtn.classList.remove('danger');
            lastfmToggleSetting.style.display = 'none';
            lastfmLoveSetting.style.display = 'none';
            lastfmCustomCredsToggleSetting.style.display = 'none';
            lastfmCustomCredsSetting.style.display = 'none';
            // Hide credential auth by default - only show on OAuth failure
            hideCredentialAuth();
        }
    }

    function showCredentialAuth() {
        if (lastfmCredentialAuth) lastfmCredentialAuth.style.display = 'block';
        if (lastfmCredentialForm) lastfmCredentialForm.style.display = 'block';
        // Focus on username field
        if (lastfmUsernameInput) lastfmUsernameInput.focus();
    }

    function hideCredentialAuth() {
        if (lastfmCredentialAuth) lastfmCredentialAuth.style.display = 'none';
        if (lastfmCredentialForm) lastfmCredentialForm.style.display = 'none';
        if (lastfmUsernameInput) lastfmUsernameInput.value = '';
        if (lastfmPasswordInput) lastfmPasswordInput.value = '';
    }

    function updateCustomCredsUI() {
        const useCustom = lastFMStorage.useCustomCredentials();
        lastfmCustomCredsSetting.style.display = useCustom ? 'flex' : 'none';

        if (useCustom) {
            lastfmCustomApiKey.value = lastFMStorage.getCustomApiKey();
            lastfmCustomApiSecret.value = lastFMStorage.getCustomApiSecret();

            const hasCreds = lastFMStorage.getCustomApiKey() && lastFMStorage.getCustomApiSecret();
            lastfmClearCustomCreds.style.display = hasCreds ? '' : 'none';
        }
    }

    updateLastFMUI();

    lastfmConnectBtn?.addEventListener('click', async () => {
        if (scrobbler.lastfm.isAuthenticated()) {
            if (
                await showConfirmDialog({
                    title: 'Disconnect Last.fm',
                    message: 'Disconnect Your Last.fm Account?',
                    confirmLabel: 'Disconnect',
                    isDanger: true,
                })
            ) {
                scrobbler.lastfm.disconnect();
                updateLastFMUI();
            }
            return;
        }

        let authWindow = window.open('', '_blank');
        if (authWindow) authWindow.opener = null;

        lastfmConnectBtn.disabled = true;
        setButtonLabel(lastfmConnectBtn, 'Opening Last.fm…');

        try {
            const { token, url } = await scrobbler.lastfm.getAuthUrl();
            const safeUrl = sanitizeHttpUrl(url);

            if (authWindow && safeUrl) {
                authWindow.location.href = safeUrl;
            } else {
                authWindow?.close();
                showNotification('The Sign-In Window Was Blocked. Allow Popups and Try Again.', 'error');
                setButtonLabel(lastfmConnectBtn, 'Connect Last.fm');
                lastfmConnectBtn.disabled = false;
                return;
            }

            setButtonLabel(lastfmConnectBtn, 'Waiting for Authorization…');

            let attempts = 0;
            const maxAttempts = 5;

            const checkAuth = setInterval(async () => {
                attempts++;

                if (attempts > maxAttempts) {
                    clearInterval(checkAuth);
                    if (authWindow && !authWindow.closed) authWindow.close();
                    setButtonLabel(lastfmConnectBtn, 'Connect Last.fm');
                    lastfmConnectBtn.disabled = false;
                    // Ask user if they want to use credentials instead
                    if (
                        await showConfirmDialog({
                            title: 'Authorization Timed Out',
                            message: 'Would You Like to Sign In With Your Last.fm Username and Password Instead?',
                            confirmLabel: 'Use Credentials',
                        })
                    ) {
                        showCredentialAuth();
                    }
                    return;
                }

                try {
                    const result = await scrobbler.lastfm.completeAuthentication(token);

                    if (result.success) {
                        clearInterval(checkAuth);
                        if (authWindow && !authWindow.closed) authWindow.close();
                        lastFMStorage.setEnabled(true);
                        lastfmToggle.checked = true;
                        updateLastFMUI();
                        lastfmConnectBtn.disabled = false;
                    }
                } catch {
                    // Still waiting
                }
            }, 2000);
        } catch (error) {
            console.error('Last.fm connection failed:', error);
            if (authWindow && !authWindow.closed) authWindow.close();
            setButtonLabel(lastfmConnectBtn, 'Connect Last.fm');
            lastfmConnectBtn.disabled = false;
            // Ask user if they want to use credentials instead
            if (
                await showConfirmDialog({
                    title: 'Connection Failed',
                    message: 'Last.fm Did Not Respond. You Can Sign In With Your Username and Password Instead.',
                    confirmLabel: 'Use Credentials',
                })
            ) {
                showCredentialAuth();
            }
        }
    });

    // Last.fm Toggles
    if (lastfmToggle) {
        lastfmToggle.addEventListener('change', (e) => {
            lastFMStorage.setEnabled(e.target.checked);
        });
    }

    if (lastfmLoveToggle) {
        lastfmLoveToggle.addEventListener('change', (e) => {
            lastFMStorage.setLoveOnLike(e.target.checked);
        });
    }

    // Custom Credentials Toggle
    if (lastfmCustomCredsToggle) {
        lastfmCustomCredsToggle.addEventListener('change', (e) => {
            lastFMStorage.setUseCustomCredentials(e.target.checked);
            updateCustomCredsUI();

            // Reload credentials in the scrobbler
            scrobbler.lastfm.reloadCredentials();

            // If credentials are being disabled, clear any existing session
            if (!e.target.checked && scrobbler.lastfm.isAuthenticated()) {
                scrobbler.lastfm.disconnect();
                updateLastFMUI();
                showNotification('Switched to the Default API Credentials. Reconnect to Last.fm.', 'info');
            }
        });
    }

    // Save Custom Credentials
    if (lastfmSaveCustomCreds) {
        lastfmSaveCustomCreds.addEventListener('click', () => {
            const apiKey = lastfmCustomApiKey.value.trim();
            const apiSecret = lastfmCustomApiSecret.value.trim();

            if (!apiKey || !apiSecret) {
                showNotification('Enter Both the API Key and the API Secret.', 'error');
                return;
            }

            lastFMStorage.setCustomApiKey(apiKey);
            lastFMStorage.setCustomApiSecret(apiSecret);

            // Reload credentials
            scrobbler.lastfm.reloadCredentials();

            updateCustomCredsUI();
            showNotification('Custom API Credentials Saved. Reconnect to Last.fm to Apply Them.', 'success');

            // Disconnect current session if authenticated
            if (scrobbler.lastfm.isAuthenticated()) {
                scrobbler.lastfm.disconnect();
                updateLastFMUI();
            }
        });
    }

    // Clear Custom Credentials
    if (lastfmClearCustomCreds) {
        lastfmClearCustomCreds.addEventListener('click', async () => {
            if (
                await showConfirmDialog({
                    title: 'Clear Custom Credentials',
                    message: 'Clear Your Custom Last.fm API Credentials?',
                    confirmLabel: 'Clear',
                    isDanger: true,
                })
            ) {
                lastFMStorage.clearCustomCredentials();
                lastfmCustomApiKey.value = '';
                lastfmCustomApiSecret.value = '';
                lastfmCustomCredsToggle.checked = false;

                // Reload credentials
                scrobbler.lastfm.reloadCredentials();

                updateCustomCredsUI();

                // Disconnect current session if authenticated
                if (scrobbler.lastfm.isAuthenticated()) {
                    scrobbler.lastfm.disconnect();
                    updateLastFMUI();
                    showNotification('Custom Credentials Cleared. Switched to Default API Credentials.', 'info');
                }
            }
        });
    }

    // Last.fm Credential Auth - Login with credentials
    if (lastfmLoginCredentialsBtn) {
        lastfmLoginCredentialsBtn.addEventListener('click', async () => {
            const username = lastfmUsernameInput?.value?.trim();
            const password = lastfmPasswordInput?.value;

            if (!username || !password) {
                showNotification('Enter Your Username and Password.', 'error');
                return;
            }

            lastfmLoginCredentialsBtn.disabled = true;
            setButtonLabel(lastfmLoginCredentialsBtn, 'Signing In…');

            try {
                const result = await scrobbler.lastfm.authenticateWithCredentials(username, password);
                if (result.success) {
                    lastFMStorage.setEnabled(true);
                    lastfmToggle.checked = true;
                    updateLastFMUI();
                    // Clear password for security
                    if (lastfmPasswordInput) lastfmPasswordInput.value = '';
                }
            } catch (error) {
                console.error('Last.fm credential login failed:', error);
                showNotification(`Last.fm Rejected the Sign-In. ${error.message}`, 'error');
            } finally {
                lastfmLoginCredentialsBtn.disabled = false;
                setButtonLabel(lastfmLoginCredentialsBtn, 'Sign In');
            }
        });
    }

    // Last.fm Credential Auth - Switch back to OAuth
    if (lastfmUseOAuthBtn) {
        lastfmUseOAuthBtn.addEventListener('click', () => {
            hideCredentialAuth();
        });
    }

    // ========================================
    // Global Scrobble Settings
    // ========================================
    const scrobblePercentageSlider = document.getElementById('scrobble-percentage-slider');
    const scrobblePercentageInput = document.getElementById('scrobble-percentage-input');

    if (scrobblePercentageSlider && scrobblePercentageInput) {
        const percentage = lastFMStorage.getScrobblePercentage();
        scrobblePercentageSlider.value = percentage;
        scrobblePercentageInput.value = percentage;

        scrobblePercentageSlider.addEventListener('input', (e) => {
            const newPercentage = parseInt(e.target.value, 10);
            scrobblePercentageInput.value = newPercentage;
            lastFMStorage.setScrobblePercentage(newPercentage);
        });

        scrobblePercentageInput.addEventListener('change', (e) => {
            let newPercentage = parseInt(e.target.value, 10);
            newPercentage = Math.max(1, Math.min(100, newPercentage || 75));
            scrobblePercentageSlider.value = newPercentage;
            scrobblePercentageInput.value = newPercentage;
            lastFMStorage.setScrobblePercentage(newPercentage);
        });

        scrobblePercentageInput.addEventListener('input', (e) => {
            let newPercentage = parseInt(e.target.value, 10);
            if (!isNaN(newPercentage) && newPercentage >= 1 && newPercentage <= 100) {
                scrobblePercentageSlider.value = newPercentage;
                lastFMStorage.setScrobblePercentage(newPercentage);
            }
        });
    }

    // ========================================
    // Sonosphere Settings
    // ========================================
    const sonoConnectBtn = document.getElementById('sonosphere-connect-btn');
    const sonoStatus = document.getElementById('sonosphere-status');
    const sonoToggle = document.getElementById('sonosphere-toggle');
    const sonoToggleSetting = document.getElementById('sonosphere-toggle-setting');
    const sonoLoveToggle = document.getElementById('sonosphere-love-toggle');
    const sonoLoveSetting = document.getElementById('sonosphere-love-setting');

    function updateSonosphereUI() {
        // Use the stored session (not isAuthenticated) so turning scrobbling off
        // doesn't make the account look disconnected.
        const sono = scrobbler.sonosphere;
        if (sono.sessionKey) {
            sonoStatus.textContent = `Connected as ${sono.username}`;
            setButtonLabel(sonoConnectBtn, 'Disconnect');
            sonoConnectBtn.classList.add('danger');
            sonoToggleSetting.style.display = 'flex';
            sonoLoveSetting.style.display = 'flex';
            sonoToggle.checked = sonosphereSettings.isEnabled();
            sonoLoveToggle.checked = sonosphereSettings.shouldLoveOnLike();
        } else {
            sonoStatus.textContent = 'Connect Your Sonosphere Account to Scrobble Tracks';
            setButtonLabel(sonoConnectBtn, 'Connect Sonosphere');
            sonoConnectBtn.classList.remove('danger');
            sonoToggleSetting.style.display = 'none';
            sonoLoveSetting.style.display = 'none';
        }
    }

    if (sonoConnectBtn) {
        updateSonosphereUI();

        sonoConnectBtn.addEventListener('click', async () => {
            const sono = scrobbler.sonosphere;

            if (sono.sessionKey) {
                if (
                    await showConfirmDialog({
                        title: 'Disconnect Sonosphere',
                        message: 'Disconnect Your Sonosphere Account?',
                        confirmLabel: 'Disconnect',
                        isDanger: true,
                    })
                ) {
                    sono.disconnect();
                    updateSonosphereUI();
                }
                return;
            }

            // Open synchronously within the click to avoid popup blockers
            const authWindow = window.open('', '_blank');
            if (authWindow) authWindow.opener = null;

            const resetButton = () => {
                setButtonLabel(sonoConnectBtn, 'Connect Sonosphere');
                sonoConnectBtn.disabled = false;
            };

            sonoConnectBtn.disabled = true;
            setButtonLabel(sonoConnectBtn, 'Opening Sonosphere…');

            try {
                const { token, url } = await sono.getAuthUrl();
                const safeUrl = sanitizeHttpUrl(url);

                if (!authWindow || !safeUrl) {
                    authWindow?.close();
                    showNotification('The Sign-In Window Was Blocked. Allow Popups and Try Again.', 'error');
                    resetButton();
                    return;
                }
                authWindow.location.href = safeUrl;

                setButtonLabel(sonoConnectBtn, 'Waiting for Authorization…');

                let attempts = 0;
                const maxAttempts = 60; // 2 minutes

                const checkAuth = setInterval(async () => {
                    attempts++;

                    if (attempts > maxAttempts) {
                        clearInterval(checkAuth);
                        resetButton();
                        if (!authWindow.closed) authWindow.close();
                        showNotification('Authorization Timed Out. Try Again.', 'error');
                        return;
                    }

                    try {
                        const result = await sono.completeAuthentication(token);
                        if (result.success) {
                            clearInterval(checkAuth);
                            if (!authWindow.closed) authWindow.close();
                            sonosphereSettings.setEnabled(true);
                            sonoConnectBtn.disabled = false;
                            updateSonosphereUI();
                            showNotification(`Connected to Sonosphere as ${result.username}`, 'success');
                        }
                    } catch {
                        // Not authorized yet
                    }
                }, 2000);
            } catch (error) {
                console.error('Sonosphere connection failed:', error);
                showNotification(`Sonosphere Did Not Connect. ${error.message}`, 'error');
                resetButton();
                if (authWindow && !authWindow.closed) authWindow.close();
            }
        });

        sonoToggle?.addEventListener('change', (e) => {
            sonosphereSettings.setEnabled(e.target.checked);
        });

        sonoLoveToggle?.addEventListener('change', (e) => {
            sonosphereSettings.setLoveOnLike(e.target.checked);
        });
    }

    // ========================================
    // ListenBrainz Settings
    // ========================================
    const lbToggle = document.getElementById('listenbrainz-enabled-toggle');
    const lbTokenSetting = document.getElementById('listenbrainz-token-setting');
    const lbCustomUrlSetting = document.getElementById('listenbrainz-custom-url-setting');
    const lbLoveSetting = document.getElementById('listenbrainz-love-setting');
    const lbLoveToggle = document.getElementById('listenbrainz-love-toggle');
    const lbTokenInput = document.getElementById('listenbrainz-token-input');
    const lbCustomUrlInput = document.getElementById('listenbrainz-custom-url-input');

    const updateListenBrainzUI = () => {
        const isEnabled = listenBrainzSettings.isEnabled();
        if (lbToggle) lbToggle.checked = isEnabled;
        if (lbTokenSetting) lbTokenSetting.style.display = isEnabled ? 'flex' : 'none';
        if (lbCustomUrlSetting) lbCustomUrlSetting.style.display = isEnabled ? 'flex' : 'none';
        if (lbLoveSetting) lbLoveSetting.style.display = isEnabled ? 'flex' : 'none';
        if (lbTokenInput) lbTokenInput.value = listenBrainzSettings.getToken();
        if (lbCustomUrlInput) lbCustomUrlInput.value = listenBrainzSettings.getCustomUrl();
        if (lbLoveToggle) lbLoveToggle.checked = listenBrainzSettings.shouldLoveOnLike();
    };

    updateListenBrainzUI();

    if (lbToggle) {
        lbToggle.addEventListener('change', (e) => {
            const enabled = e.target.checked;
            listenBrainzSettings.setEnabled(enabled);
            updateListenBrainzUI();
        });
    }

    if (lbTokenInput) {
        lbTokenInput.addEventListener('change', (e) => {
            listenBrainzSettings.setToken(e.target.value.trim());
        });
    }

    if (lbCustomUrlInput) {
        lbCustomUrlInput.addEventListener('change', (e) => {
            listenBrainzSettings.setCustomUrl(e.target.value.trim());
        });
    }

    if (lbLoveToggle) {
        lbLoveToggle.addEventListener('change', (e) => {
            listenBrainzSettings.setLoveOnLike(e.target.checked);
        });
    }

    // ========================================
    // Maloja Settings
    // ========================================
    const malojaToggle = document.getElementById('maloja-enabled-toggle');
    const malojaTokenSetting = document.getElementById('maloja-token-setting');
    const malojaCustomUrlSetting = document.getElementById('maloja-custom-url-setting');
    const malojaTokenInput = document.getElementById('maloja-token-input');
    const malojaCustomUrlInput = document.getElementById('maloja-custom-url-input');

    const updateMalojaUI = () => {
        const isEnabled = malojaSettings.isEnabled();
        if (malojaToggle) malojaToggle.checked = isEnabled;
        if (malojaTokenSetting) malojaTokenSetting.style.display = isEnabled ? 'flex' : 'none';
        if (malojaCustomUrlSetting) malojaCustomUrlSetting.style.display = isEnabled ? 'flex' : 'none';
        if (malojaTokenInput) malojaTokenInput.value = malojaSettings.getToken();
        if (malojaCustomUrlInput) malojaCustomUrlInput.value = malojaSettings.getCustomUrl();
    };

    updateMalojaUI();

    if (malojaToggle) {
        malojaToggle.addEventListener('change', (e) => {
            const enabled = e.target.checked;
            malojaSettings.setEnabled(enabled);
            updateMalojaUI();
        });
    }

    if (malojaTokenInput) {
        malojaTokenInput.addEventListener('change', (e) => {
            malojaSettings.setToken(e.target.value.trim());
        });
    }

    if (malojaCustomUrlInput) {
        malojaCustomUrlInput.addEventListener('change', (e) => {
            malojaSettings.setCustomUrl(e.target.value.trim());
        });
    }

    // ========================================
    // Libre.fm Settings
    // ========================================
    const librefmConnectBtn = document.getElementById('librefm-connect-btn');
    const librefmStatus = document.getElementById('librefm-status');
    const librefmToggle = document.getElementById('librefm-toggle');
    const librefmToggleSetting = document.getElementById('librefm-toggle-setting');
    const librefmLoveToggle = document.getElementById('librefm-love-toggle');
    const librefmLoveSetting = document.getElementById('librefm-love-setting');

    function updateLibreFmUI() {
        if (scrobbler.librefm.isAuthenticated()) {
            librefmStatus.textContent = `Connected as ${scrobbler.librefm.username}`;
            setButtonLabel(librefmConnectBtn, 'Disconnect');
            librefmConnectBtn.classList.add('danger');
            librefmToggleSetting.style.display = 'flex';
            librefmLoveSetting.style.display = 'flex';
            librefmToggle.checked = libreFmSettings.isEnabled();
            librefmLoveToggle.checked = libreFmSettings.shouldLoveOnLike();
        } else {
            librefmStatus.textContent = 'Connect Your Libre.fm Account to Scrobble Tracks';
            setButtonLabel(librefmConnectBtn, 'Connect Libre.fm');
            librefmConnectBtn.classList.remove('danger');
            librefmToggleSetting.style.display = 'none';
            librefmLoveSetting.style.display = 'none';
        }
    }

    if (librefmConnectBtn) {
        updateLibreFmUI();

        librefmConnectBtn.addEventListener('click', async () => {
            if (scrobbler.librefm.isAuthenticated()) {
                if (
                    await showConfirmDialog({
                        title: 'Disconnect Libre.fm',
                        message: 'Disconnect Your Libre.fm Account?',
                        confirmLabel: 'Disconnect',
                        isDanger: true,
                    })
                ) {
                    scrobbler.librefm.disconnect();
                    updateLibreFmUI();
                }
                return;
            }

            let authWindow = window.open('', '_blank');
            if (authWindow) authWindow.opener = null;

            librefmConnectBtn.disabled = true;
            setButtonLabel(librefmConnectBtn, 'Opening Libre.fm…');

            try {
                const { token, url } = await scrobbler.librefm.getAuthUrl();
                const safeUrl = sanitizeHttpUrl(url);

                if (authWindow && safeUrl) {
                    authWindow.location.href = safeUrl;
                } else {
                    authWindow?.close();
                    showNotification('The Sign-In Window Was Blocked. Allow Popups and Try Again.', 'error');
                    setButtonLabel(librefmConnectBtn, 'Connect Libre.fm');
                    librefmConnectBtn.disabled = false;
                    return;
                }

                setButtonLabel(librefmConnectBtn, 'Waiting for Authorization…');

                let attempts = 0;
                const maxAttempts = 30;

                const checkAuth = setInterval(async () => {
                    attempts++;

                    if (attempts > maxAttempts) {
                        clearInterval(checkAuth);
                        setButtonLabel(librefmConnectBtn, 'Connect Libre.fm');
                        librefmConnectBtn.disabled = false;
                        if (authWindow && !authWindow.closed) authWindow.close();
                        showNotification('Authorization Timed Out. Try Again.', 'error');
                        return;
                    }

                    try {
                        const result = await scrobbler.librefm.completeAuthentication(token);

                        if (result.success) {
                            clearInterval(checkAuth);
                            if (authWindow && !authWindow.closed) authWindow.close();
                            libreFmSettings.setEnabled(true);
                            librefmToggle.checked = true;
                            updateLibreFmUI();
                            librefmConnectBtn.disabled = false;
                            showNotification(`Connected to Libre.fm as ${result.username}`, 'success');
                        }
                    } catch {
                        // Still waiting
                    }
                }, 2000);
            } catch (error) {
                console.error('Libre.fm connection failed:', error);
                showNotification(`Libre.fm Did Not Connect. ${error.message}`, 'error');
                setButtonLabel(librefmConnectBtn, 'Connect Libre.fm');
                librefmConnectBtn.disabled = false;
                if (authWindow && !authWindow.closed) authWindow.close();
            }
        });

        // Libre.fm Toggles
        if (librefmToggle) {
            librefmToggle.addEventListener('change', (e) => {
                libreFmSettings.setEnabled(e.target.checked);
            });
        }

        if (librefmLoveToggle) {
            librefmLoveToggle.addEventListener('change', (e) => {
                libreFmSettings.setLoveOnLike(e.target.checked);
            });
        }
    }
}
