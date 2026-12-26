// functions/_shared/botMeta.js
import { FAQ, FEATURES, getFaqSchema, getSiteSchema, PAGES, SITE_NAME, SITE_ORIGIN } from '../../js/siteMeta.js';

// Search engines and link previews first, then the crawlers and live fetchers of AI assistants
const BOT_USER_AGENT_REGEX =
    /discordbot|twitterbot|facebookexternalhit|bingbot|googlebot|slurp|whatsapp|pinterest|slackbot|telegrambot|linkedinbot|mastodon|signal|snapchat|redditbot|skypeuripreview|viberbot|linebot|embedly|quora|outbrain|tumblr|duckduckbot|yandexbot|rogerbot|showyoubot|kakaotalk|naverbot|seznambot|mediapartners|adsbot|petalbot|applebot|ia_archiver|gptbot|oai-searchbot|chatgpt-user|claudebot|claude-user|claude-searchbot|perplexitybot|perplexity-user|ccbot|amazonbot|meta-externalagent|meta-externalfetcher|duckassistbot|mistralai-user|bytespider|youbot|cohere-ai/i;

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
 * Maps a request to its one public address: the official origin, without a query, trailing slash, or legacy "t/" prefix.
 *
 * @param {string} pageUrl
 * @returns {string}
 */
export function getCanonicalUrl(pageUrl) {
    const url = sanitizeHttpUrl(pageUrl);
    if (!url) return '';
    const path = new URL(url).pathname.replace(/^\/(album|artist|playlist|track)\/t\//, '/$1/').replace(/\/+$/, '');
    return `${SITE_ORIGIN}${path || '/'}`;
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
 *   bodyHtml?: string,
 *   schema?: object | object[],
 *   index?: boolean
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
    schema = [],
    index = true,
}) {
    const validatedImageUrl = sanitizeHttpUrl(imageUrl);
    const validatedPageUrl = getCanonicalUrl(pageUrl);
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

    const schemaHtml = [schema]
        .flat()
        .map((item) => `<script type="application/ld+json">${JSON.stringify(item).replace(/</g, '\\u003c')}</script>`)
        .join('\n    ');

    const metaHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${safeTitle}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="${safeDescription}">
    <meta name="robots" content="${index ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, follow'}">
    <link rel="canonical" href="${safePageUrl}">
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
    ${schemaHtml}
</head>
<body>
    <main>
    ${bodyHtml || defaultBody}
    </main>
    ${SITE_NAV_HTML}
</body>
</html>`;

    return new Response(metaHtml, {
        headers: {
            'content-type': 'text/html;charset=UTF-8',
            'x-content-type-options': 'nosniff',
        },
    });
}

const SITE_NAV_HTML = `<nav aria-label="Monochrome"><ul>${Object.entries(PAGES)
    .filter(([, page]) => page.index !== false)
    .map(([path, page]) => `<li><a href="${SITE_ORIGIN}${path}">${escapeHtml(page.title)}</a></li>`)
    .join('')}</ul></nav>`;

const ABOUT_HTML = `<h2>Features</h2>
    <ul>${FEATURES.map(([name, text]) => `<li><strong>${escapeHtml(name)}:</strong> ${escapeHtml(text)}</li>`).join('')}</ul>
    <h2>Frequently Asked Questions</h2>
    ${FAQ.map(({ question, answer }) => `<h3>${escapeHtml(question)}</h3><p>${escapeHtml(answer)}</p>`).join('\n    ')}`;

/**
 * Builds a Pages Function handler that describes a fixed page to crawlers and serves the app to everyone else.
 *
 * @param {keyof typeof PAGES} path
 * @returns {(context: { request: Request, env: Record<string, any> }) => Promise<Response>}
 */
export function createStaticBotHandler(path) {
    const { title, description, index = true } = PAGES[path];
    const isAbout = path === '/about';
    return async function onRequest(context) {
        const { request, env } = context;
        if (!isBotRequest(request)) return serveSpaFallback(request, env);
        return renderBotMetaResponse({
            title: `${title} | ${SITE_NAME}`,
            description,
            pageUrl: `${SITE_ORIGIN}${path}`,
            index,
            schema: isAbout ? [getSiteSchema(), getFaqSchema()] : getSiteSchema(),
            bodyHtml: `<h1>${escapeHtml(title)}</h1>\n    <p>${escapeHtml(description)}</p>${isAbout ? `\n    ${ABOUT_HTML}` : ''}`,
        });
    };
}
