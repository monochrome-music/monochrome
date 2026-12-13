const SENSITIVE_KEY = /(authorization|cookie|password|secret|token|jwt|api.?key|decryption|manifest|url)/i;
const ISSUE_URL = 'https://github.com/monochrome-music/monochrome/issues/new';
const MAX_DIAGNOSTIC_LENGTH = 6000;

const sanitizeErrorReportDetails = (value: unknown, seen = new WeakSet<object>()): unknown => {
    if (value instanceof Error) return { name: value.name, message: value.message };
    if (typeof value === 'string') {
        return value
            .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
            .replace(/([?&](?:token|key|signature|jwt|authorization)=)[^&\s]+/gi, '$1[redacted]');
    }
    if (!value || typeof value !== 'object') return value;
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    if (Array.isArray(value)) return value.map((item) => sanitizeErrorReportDetails(item, seen));
    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
            key,
            SENSITIVE_KEY.test(key) ? '[redacted]' : sanitizeErrorReportDetails(item, seen),
        ])
    );
};

const environment = (): Record<string, string> => ({
    page: `${location.origin}${location.pathname}${location.hash}`,
    browser: navigator.userAgent,
    language: navigator.language || 'unknown',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    commit: import.meta.env.VITE_COMMIT_HASH ?? 'dev',
});

export const buildErrorReportUrl = (message: string, details?: unknown): string => {
    const text = message || 'Unexpected error';
    let diagnostic = details
        ? JSON.stringify(sanitizeErrorReportDetails(details), null, 2)
        : 'No additional diagnostic data captured.';
    if (diagnostic.length > MAX_DIAGNOSTIC_LENGTH) {
        diagnostic = `${diagnostic.slice(0, MAX_DIAGNOSTIC_LENGTH)}\n… (truncated)`;
    }
    const body = [
        '### Error',
        text,
        '',
        '### Environment',
        ...Object.entries(environment()).map(([key, value]) => `- ${key}: ${value}`),
        '',
        '### Diagnostic details',
        '```json',
        diagnostic,
        '```',
        '',
        '### Steps to reproduce',
        '1. ',
    ].join('\n');
    const url = new URL(ISSUE_URL);
    url.searchParams.set('title', `[Bug] ${text}`.slice(0, 120));
    url.searchParams.set('body', body);
    return url.toString();
};
