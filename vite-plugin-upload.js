import { Blob } from 'buffer';
import fs from 'fs';
import { basename } from 'path';
import { formidable } from 'formidable';
import { loadEnv } from 'vite';
import { isSameOriginRequest, safeTokenEquals } from './vite-plugin-auth-gate.js';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
]);

function sendJson(res, statusCode, payload) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(payload));
}

function sanitizeUploadFilename(name) {
    const base = basename(String(name || 'upload.png'));
    const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
    return cleaned || 'upload.png';
}

export function createUploadMiddleware(getEnv, fetchFn = globalThis.fetch) {
    return async (req, res, next) => {
        if (req.url.split('?')[0] !== '/upload' || req.method !== 'POST') {
            next();
            return;
        }

        const env = getEnv() || {};
        if (!isSameOriginRequest(req)) {
            sendJson(res, 403, { success: false, error: 'Forbidden origin' });
            return;
        }

        const expectedKey = env.MEDIA_UPLOAD_API_KEY;
        const providedKey = typeof req.headers?.['x-api-key'] === 'string' ? req.headers['x-api-key'] : '';
        const hasValidApiKey = expectedKey ? safeTokenEquals(providedKey, expectedKey) : false;
        const requireSession = (env.AUTH_ENABLED ?? 'false') !== 'false';

        if (expectedKey && !hasValidApiKey && !(requireSession && req.session?.uid)) {
            sendJson(res, 401, { success: false, error: 'Unauthorized upload' });
            return;
        }

        if (requireSession && !req.session?.uid && !hasValidApiKey) {
            sendJson(res, 401, { success: false, error: 'Authentication required' });
            return;
        }

        const form = formidable({
            maxFileSize: MAX_UPLOAD_BYTES,
            maxFiles: 1,
            allowEmptyFiles: false,
        });

        let uploadedFile = null;
        try {
            const [_fields, files] = await form.parse(req);
            uploadedFile = files.file?.[0] || null;

            if (!uploadedFile) {
                sendJson(res, 400, { success: false, error: 'No file provided' });
                return;
            }

            if (!ALLOWED_IMAGE_MIME_TYPES.has(uploadedFile.mimetype)) {
                sendJson(res, 415, { success: false, error: 'Unsupported media type' });
                return;
            }

            if (uploadedFile.size > MAX_UPLOAD_BYTES) {
                sendJson(res, 413, { success: false, error: 'File exceeds 10MB limit' });
                return;
            }

            const fileData = fs.readFileSync(uploadedFile.filepath);
            const useR2 = env.R2_ENABLED === 'true';
            if (useR2) {
                console.log('R2 upload flag set, using fallback upstream host.');
            }

            const formData = new FormData();
            formData.append('reqtype', 'fileupload');
            formData.append(
                'fileToUpload',
                new Blob([fileData], { type: uploadedFile.mimetype }),
                sanitizeUploadFilename(uploadedFile.originalFilename)
            );

            const response = await fetchFn('https://catbox.moe/user/api.php', {
                method: 'POST',
                body: formData,
            });
            const url = (await response.text()).trim();

            if (!response.ok || !/^https?:\/\//i.test(url)) {
                throw new Error('Upstream upload rejected');
            }

            sendJson(res, 200, { success: true, url });
        } catch (err) {
            if (err?.code === 1009 || err?.httpCode === 413) {
                sendJson(res, 413, { success: false, error: 'File exceeds 10MB limit' });
                return;
            }
            console.error('Local upload error:', err);
            sendJson(res, 500, { success: false, error: 'Upload failed' });
        } finally {
            if (uploadedFile?.filepath && fs.existsSync(uploadedFile.filepath)) {
                try {
                    fs.unlinkSync(uploadedFile.filepath);
                } catch {
                    // Best-effort temp cleanup
                }
            }
        }
    };
}

export default function uploadPlugin() {
    let env = {};
    const handler = createUploadMiddleware(() => env);

    return {
        name: 'upload-plugin',
        config(_, { mode }) {
            env = loadEnv(mode, process.cwd(), '');
        },
        configureServer(server) {
            server.middlewares.use(handler);
        },
        configurePreviewServer(server) {
            server.middlewares.use(handler);
        },
    };
}
