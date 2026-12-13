export const plainText = (html: string): string =>
    new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();

const dateFormat = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export const episodeDate = (publishedAt: number): string =>
    publishedAt ? dateFormat.format(new Date(publishedAt * 1000)) : '';
