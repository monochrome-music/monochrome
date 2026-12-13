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
        super('This content is unavailable.');
        this.name = 'ContentBlockedError';
    }
}

export class NoSourceError extends Error {
    readonly code = 'NO_SOURCE';

    constructor(message = 'This track is unavailable') {
        super(message);
        this.name = 'NoSourceError';
    }
}
