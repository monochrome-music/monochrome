/** What an uploaded cover or avatar may be. The browser and the upload route of the server share it. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Accepted types and the file extension the server gives each of them. */
export const IMAGE_EXTENSIONS = new Map([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
    ['image/gif', 'gif'],
    ['image/avif', 'avif'],
]);
