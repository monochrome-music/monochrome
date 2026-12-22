/** HTML escaping and counted nouns. */

export const escapeHtml = (unsafe) => {
    if (typeof unsafe !== 'string') return unsafe;
    return unsafe
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
};

export const decodeHtml = (html) => {
    if (!html) return '';
    if (typeof DOMParser !== 'undefined') {
        const doc = new DOMParser().parseFromString(String(html), 'text/html');
        return doc.body?.textContent || '';
    }
    return String(html);
};

/**
 * Formats a count with its noun, for example "1 Track" or "12 Tracks".
 *
 * @param {number} count
 * @param {string} noun Singular noun in Title Case
 */
export const formatCount = (count, noun) => `${Number(count).toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;
