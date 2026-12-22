import { buildErrorReportUrl } from './errorReport.js';
import { SVG_CLOSE } from './icons.ts';

let notificationContainer = null;

// Transient playback/download failures that are not actionable bugs.
const NO_ISSUE_REPORT_PATTERN =
    /could not find audio source|failed to play album|couldn'?t download|failed to download/i;

/**
 * Ensures the persistent notification container exists and returns it.
 *
 * @returns {HTMLDivElement}
 */
export function ensureNotificationContainer() {
    if (!notificationContainer || !notificationContainer.isConnected) {
        notificationContainer = document.createElement('div');
        notificationContainer.id = 'download-notifications';
        notificationContainer.setAttribute('role', 'status');
        document.body.appendChild(notificationContainer);
    }
    return notificationContainer;
}

/**
 * Removes #download-notifications from the DOM when empty.
 */
export function cleanupNotificationContainerIfEmpty() {
    if (notificationContainer && notificationContainer.children.length === 0) {
        notificationContainer.remove();
        notificationContainer = null;
    }
}

/**
 * Displays a transient notification toast inside #download-notifications.
 *
 * @param {string} message Text shown to the user
 * @param {string|{ type?: string, reportIssue?: boolean, details?: unknown, error?: unknown }} [options={}]
 */
export function showNotification(message, options = {}) {
    const normalized = typeof options === 'string' ? { type: options } : options;
    const container = ensureNotificationContainer();

    const notifEl = document.createElement('div');
    notifEl.className = 'download-task';

    const innerDiv = document.createElement('div');
    innerDiv.className = 'notification-message';
    innerDiv.textContent = message;
    notifEl.appendChild(innerDiv);

    const isError =
        normalized.type === 'error' ||
        /\b(error|failed|failure|could not|couldn't|cannot|unable|unavailable|not found)\b/i.test(String(message));
    if (isError && normalized.reportIssue !== false && !NO_ISSUE_REPORT_PATTERN.test(String(message))) {
        const reportLink = document.createElement('a');
        reportLink.className = 'error-report-link';
        reportLink.href = buildErrorReportUrl(message, normalized.details || normalized.error || null);
        reportLink.target = '_blank';
        reportLink.rel = 'noopener noreferrer';
        reportLink.textContent = 'Report This Issue';
        innerDiv.appendChild(reportLink);
    }

    let dismissed = false;
    const dismiss = () => {
        if (dismissed) return;
        dismissed = true;
        notifEl.classList.add('is-leaving');
        setTimeout(() => notifEl.remove(), 300);
    };

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'notification-close';
    closeBtn.setAttribute('aria-label', 'Dismiss');
    closeBtn.innerHTML = SVG_CLOSE(16);
    closeBtn.addEventListener('click', dismiss);
    notifEl.classList.add('dismissible');
    notifEl.appendChild(closeBtn);

    container.appendChild(notifEl);

    setTimeout(dismiss, isError ? 10000 : 3000);
}
