// js/mediaUpload.js
import { sanitizeHttpUrl } from './security.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

/**
 * Validates and uploads a raster image via configured upload worker or local /upload endpoint.
 *
 * @param {File} file
 * @param {{ normalizeSpaces?: boolean }} [options]
 * @returns {Promise<string>}
 */
export async function uploadMediaImage(file, { normalizeSpaces = false } = {}) {
    if (!file || typeof file.size !== 'number') {
        throw new Error('No image file selected');
    }
    if (file.size > MAX_UPLOAD_BYTES) {
        throw new Error('File exceeds 10MB');
    }
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
        throw new Error('Unsupported image format');
    }

    const rawName = normalizeSpaces ? file.name.replace(/\s+/g, '_') : file.name;
    const safeFileName = encodeURIComponent(rawName.replace(/[^a-zA-Z0-9._-]/g, '_'));
    const configuredApiKey =
        (typeof window !== 'undefined' && typeof window.__MEDIA_UPLOAD_API_KEY__ === 'string'
            ? window.__MEDIA_UPLOAD_API_KEY__
            : '') ||
        import.meta.env?.VITE_MEDIA_UPLOAD_API_KEY ||
        '';
    const configuredWorkerUrl =
        (typeof window !== 'undefined' && typeof window.__MEDIA_UPLOAD_URL__ === 'string'
            ? window.__MEDIA_UPLOAD_URL__
            : '') ||
        import.meta.env?.VITE_MEDIA_UPLOAD_URL ||
        '';

    if (configuredWorkerUrl && configuredApiKey) {
        const base = configuredWorkerUrl.replace(/\/+$/, '');
        const response = await fetch(`${base}/${safeFileName}`, {
            method: 'PUT',
            headers: {
                'x-api-key': configuredApiKey,
                'Content-Type': file.type,
            },
            body: file,
        });

        if (!response.ok) {
            if (response.status === 413) throw new Error('File exceeds 10MB');
            throw new Error(`Upload failed: ${response.status}`);
        }

        const key = (await response.text()).trim();
        const url = sanitizeHttpUrl(`https://images.monochrome.qzz.io/${key}`);
        if (!url) throw new Error('Invalid upload response URL');
        return url;
    }

    const formData = new FormData();
    formData.append('file', file);
    const localHeaders = configuredApiKey ? { 'x-api-key': configuredApiKey } : {};
    const localResponse = await fetch('/upload', {
        method: 'POST',
        headers: localHeaders,
        body: formData,
    });

    if (!localResponse.ok) {
        throw new Error(`Upload failed: ${localResponse.status}`);
    }

    const result = await localResponse.json();
    const safeUrl = sanitizeHttpUrl(result?.url);
    if (!result?.success || !safeUrl) {
        throw new Error('Upload failed');
    }
    return safeUrl;
}
