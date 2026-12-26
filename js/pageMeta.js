/** Keeps the document head in step with the open page: title, description, canonical link, previews, and indexing. */
import { formatPageTitle, PAGES, SITE_DESCRIPTION, SITE_IMAGE, SITE_ORIGIN } from './siteMeta.js';

let pageTitle = formatPageTitle(PAGES['/'].title);
let playingTitle = '';

const setContent = (selector, attribute, value) =>
    document.head.querySelector(selector)?.setAttribute(attribute, value);

const renderTitle = () => {
    document.title = playingTitle || pageTitle;
};

/** Describes the open page. Call it once the page knows what it shows. */
export function setPageMeta({
    title = '',
    description = SITE_DESCRIPTION,
    path = window.location.pathname,
    image = SITE_IMAGE,
    type = 'website',
    index = true,
} = {}) {
    pageTitle = formatPageTitle(title);
    const url = `${SITE_ORIGIN}${path === '/' ? '/' : path.replace(/\/+$/, '')}`;
    const robots = index
        ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
        : 'noindex, follow';

    setContent('link[rel="canonical"]', 'href', url);
    for (const [selector, value] of [
        ['meta[name="description"]', description],
        ['meta[name="robots"]', robots],
        ['meta[property="og:title"]', pageTitle],
        ['meta[property="og:description"]', description],
        ['meta[property="og:url"]', url],
        ['meta[property="og:type"]', type],
        ['meta[property="og:image"]', image],
        ['meta[name="twitter:title"]', pageTitle],
        ['meta[name="twitter:description"]', description],
        ['meta[name="twitter:image"]', image],
    ]) {
        setContent(selector, 'content', value);
    }
    renderTitle();
}

/** Applies the fixed description of the current address. Pages with their own content replace it when they load. */
export function setDefaultPageMeta(path = window.location.pathname) {
    const page = PAGES[path.replace(/\/+$/, '') || '/'];
    // Search results and unknown addresses are thin or duplicate content, so they stay out of the index until described
    setPageMeta(page ? { ...page, path } : { path, index: false });
}

/** Shows the playing song in the tab. An empty value returns to the page title. */
export function setPlayingTitle(title) {
    playingTitle = title || '';
    renderTitle();
}
