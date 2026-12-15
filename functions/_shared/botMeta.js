// functions/_shared/botMeta.js

const BOT_USER_AGENT_REGEX =
    /discordbot|twitterbot|facebookexternalhit|bingbot|googlebot|slurp|whatsapp|pinterest|slackbot|telegrambot|linkedinbot|mastodon|signal|snapchat|redditbot|skypeuripreview|viberbot|linebot|embedly|quora|outbrain|tumblr|duckduckbot|yandexbot|rogerbot|showyoubot|kakaotalk|naverbot|seznambot|mediapartners|adsbot|petalbot|applebot|ia_archiver/i;

/**
 * Escapes HTML special characters for safe interpolation inside elements and attributes.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
    const str =
        typeof value === 'string'
            ? value
            : typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint'
              ? String(value)
              : '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Returns true if the request User-Agent identifies a known crawler or link preview bot.
 *
 * @param {Request} request
 * @returns {boolean}
 */
export function isBotRequest(request) {
    const userAgent = request.headers.get('User-Agent') || '';
    return BOT_USER_AGENT_REGEX.test(userAgent);
}

/**
 * Returns the trimmed URL if it uses http: or https:, otherwise empty string.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeHttpUrl(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
    } catch {
        return '';
    }
}

/**
 * Serves the SPA root index.html via Cloudflare Pages static assets binding.
 *
 * @param {Request} request
 * @param {Record<string, any>} env
 * @returns {Promise<Response>}
 */
export function serveSpaFallback(request, env) {
    const url = new URL(request.url);
    url.pathname = '/';
    return env.ASSETS.fetch(new Request(url, request));
}

/**
 * Renders an escaped HTML document containing OpenGraph and Twitter meta tags for link previews.
 *
 * @param {{
 *   title: string,
 *   description: string,
 *   pageUrl: string,
 *   ogTitle?: string,
 *   ogType?: string,
 *   imageUrl?: string,
 *   twitterCard?: string,
 *   extraMetaTags?: Array<{ name?: string, property?: string, content: unknown }>,
 *   bodyHtml?: string
 * }} options
 * @returns {Response}
 */
export function renderBotMetaResponse({
    title,
    description,
    pageUrl,
    ogTitle,
    ogType = 'website',
    imageUrl = '',
    twitterCard,
    extraMetaTags = [],
    bodyHtml,
}) {
    const validatedImageUrl = sanitizeHttpUrl(imageUrl);
    const validatedPageUrl = sanitizeHttpUrl(pageUrl);
    const resolvedCard = twitterCard || (validatedImageUrl ? 'summary_large_image' : 'summary');

    const safeTitle = escapeHtml(title);
    const safeOgTitle = escapeHtml(ogTitle || title);
    const safeDescription = escapeHtml(description);
    const safePageUrl = escapeHtml(validatedPageUrl);
    const safeOgType = escapeHtml(ogType);
    const safeImageUrl = validatedImageUrl ? escapeHtml(validatedImageUrl) : '';
    const safeTwitterCard = escapeHtml(resolvedCard);

    const extraMetaHtml = extraMetaTags
        .filter((tag) => tag && tag.content !== undefined && tag.content !== null && tag.content !== '')
        .map((tag) => {
            const attr = tag.property ? `property="${escapeHtml(tag.property)}"` : `name="${escapeHtml(tag.name)}"`;
            return `<meta ${attr} content="${escapeHtml(tag.content)}">`;
        })
        .join('\n                        ');

    const defaultBody = `
                        <h1>${safeTitle}</h1>
                        <p>${safeDescription}</p>
                        ${safeImageUrl ? `<img src="${safeImageUrl}" alt="${safeOgTitle}">` : ''}
    `.trim();

    const metaHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}">
    <meta name="theme-color" content="#000000">

    <meta property="og:site_name" content="Monochrome">
    <meta property="og:title" content="${safeOgTitle}">
    <meta property="og:description" content="${safeDescription}">
    ${safeImageUrl ? `<meta property="og:image" content="${safeImageUrl}">` : ''}
    <meta property="og:type" content="${safeOgType}">
    <meta property="og:url" content="${safePageUrl}">
    ${extraMetaHtml}

    <meta name="twitter:card" content="${safeTwitterCard}">
    <meta name="twitter:title" content="${safeOgTitle}">
    <meta name="twitter:description" content="${safeDescription}">
    ${safeImageUrl ? `<meta name="twitter:image" content="${safeImageUrl}">` : ''}
</head>
<body>
    ${bodyHtml || defaultBody}
</body>
</html>`;

    return new Response(metaHtml, {
        headers: {
            'content-type': 'text/html;charset=UTF-8',
            'x-content-type-options': 'nosniff',
        },
    });
}

/**
 * Builds a Pages Function handler for static routes that only customize bot link previews.
 *
 * @param {{ title: string, description: string }} meta
 * @returns {(context: { request: Request, env: Record<string, any> }) => Promise<Response>}
 */
export function createStaticBotHandler({ title, description }) {
    return async function onRequest(context) {
        const { request, env } = context;
        if (isBotRequest(request)) {
            return renderBotMetaResponse({
                title,
                description,
                pageUrl: request.url,
            });
        }
        return serveSpaFallback(request, env);
    };
}
