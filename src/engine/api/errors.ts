import { i18n } from '@/i18n';

export class ApiError extends Error {
    readonly status: number;
    readonly url: string;

    constructor(message: string, status: number, url: string) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.url = url;
    }
}

export class NotFoundError extends ApiError {
    constructor(url: string) {
        super('Not found', 404, url);
        this.name = 'NotFoundError';
    }
}

export class ContentBlockedError extends Error {
    readonly code = 'CONTENT_BLOCKED';

    constructor() {
        super(i18n.t('engine.errors.contentBlocked'));
        this.name = 'ContentBlockedError';
    }
}

export class NoSourceError extends Error {
    readonly code = 'NO_SOURCE';
    readonly missing: boolean;

    constructor(message?: string) {
        super(message ?? i18n.t('engine.errors.trackUnavailable'));
        this.name = 'NoSourceError';
        this.missing = message === undefined;
    }
}
