import { Blob } from 'buffer';
import fs from 'fs';
import { basename } from 'path';
import { formidable } from 'formidable';
import { loadEnv } from 'vite';
import { IMAGE_EXTENSIONS, MAX_UPLOAD_BYTES } from './js/imageUploadLimits.js';
import { isSameOriginRequest, safeTokenEquals } from './vite-plugin-auth-gate.js';

const RELAY_TIMEOUT_MS = 60_000;

/** Reads the type from the first bytes, because the type a client declares proves nothing. */
export function detectImageType(bytes) {
    const text = (start, end) => bytes.toString('latin1', start, end);
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
    if (text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a') return 'image/gif';
    if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
    if (text(4, 8) === 'ftyp' && ['avif', 'avis'].includes(text(8, 12))) return 'image/avif';
    return null;
}

function sendJson(res, statusCode, payload) {
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(payload));
}

/** The extension follows the detected type, so the file host can never serve an upload as a page or script. */
function getUploadFilename(name, type) {
    const stem = basename(String(name || ''))
        .replace(/\.[^.]*$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${stem || 'upload'}.${IMAGE_EXTENSIONS.get(type)}`;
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

            if (!IMAGE_EXTENSIONS.has(uploadedFile.mimetype)) {
                sendJson(res, 415, { success: false, error: 'Unsupported media type' });
                return;
            }

            if (uploadedFile.size > MAX_UPLOAD_BYTES) {
                sendJson(res, 413, { success: false, error: 'File exceeds 10MB limit' });
                return;
            }

            const fileData = await fs.promises.readFile(uploadedFile.filepath);
            const type = detectImageType(fileData);
            if (!type) {
                sendJson(res, 415, { success: false, error: 'Unsupported media type' });
                return;
            }

            const formData = new FormData();
            formData.append('reqtype', 'fileupload');
            formData.append(
                'fileToUpload',
                new Blob([fileData], { type }),
                getUploadFilename(uploadedFile.originalFilename, type)
            );

            const response = await fetchFn('https://catbox.moe/user/api.php', {
                method: 'POST',
                body: formData,
                signal: AbortSignal.timeout(RELAY_TIMEOUT_MS),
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
