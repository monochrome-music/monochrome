import { formatDate } from '@/i18n/format';

export const plainText = (html: string): string =>
    new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();

export const episodeDate = (publishedAt: number): string =>
    publishedAt ? formatDate(publishedAt * 1000, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
