/**
 * Purpose: writes the shared titles, structured data, features, and questions from js/siteMeta.js into index.html.
 * The text is part of the served HTML, so crawlers that do not run JavaScript can read it too.
 */
import {
    FAQ,
    FEATURES,
    formatPageTitle,
    getFaqSchema,
    getSiteSchema,
    PAGES,
    SITE_DESCRIPTION,
    SITE_IMAGE,
    SITE_NAME,
    SITE_ORIGIN,
} from './js/siteMeta.js';

const escapeHtml = (value) =>
    value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const HEAD_HTML = [
    `<title>${escapeHtml(formatPageTitle(PAGES['/'].title))}</title>`,
    `<link rel="canonical" href="${SITE_ORIGIN}/" />`,
    ...[
        ['name', 'description', SITE_DESCRIPTION],
        ['name', 'robots', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'],
        ['property', 'og:type', 'website'],
        ['property', 'og:locale', 'en_US'],
        ['property', 'og:site_name', SITE_NAME],
        ['property', 'og:title', formatPageTitle(PAGES['/'].title)],
        ['property', 'og:description', SITE_DESCRIPTION],
        ['property', 'og:url', `${SITE_ORIGIN}/`],
        ['property', 'og:image', SITE_IMAGE],
        ['property', 'og:image:alt', `${SITE_NAME} Banner`],
        ['name', 'twitter:card', 'summary_large_image'],
        ['name', 'twitter:title', formatPageTitle(PAGES['/'].title)],
        ['name', 'twitter:description', SITE_DESCRIPTION],
        ['name', 'twitter:image', SITE_IMAGE],
    ].map(([kind, key, value]) => `<meta ${kind}="${key}" content="${escapeHtml(value)}" />`),
    ...[getSiteSchema(), getFaqSchema()].map(
        (schema) => `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`
    ),
].join('\n        ');

const FEATURES_HTML = `<dl class="fact-list">${FEATURES.map(
    ([name, text]) => `<div><dt>${escapeHtml(name)}</dt><dd>${escapeHtml(text)}</dd></div>`
).join('')}</dl>`;

const FAQ_HTML = FAQ.map(
    ({ question, answer }) =>
        `<details class="faq-item"><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`
).join('');

export default function siteMetaPlugin() {
    return {
        name: 'site-meta',
        transformIndexHtml: {
            order: 'pre',
            handler: (html) =>
                html
                    .replace('<!-- site-meta -->', () => HEAD_HTML)
                    .replace('<!-- site-features -->', () => FEATURES_HTML)
                    .replace('<!-- site-faq -->', () => FAQ_HTML),
        },
    };
}
