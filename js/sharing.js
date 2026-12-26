/** Share links and copying to the clipboard. */

export async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
        } catch {
            ok = false;
        }
        ta.remove();
        return ok;
    }
}

export const getShareUrl = (path) => {
    const origin = window.location.origin;
    const isApp =
        window.NL_MODE || window.__TAURI_INTERNALS__ || !/^https?:/.test(origin) || /tauri\.localhost$/.test(origin);
    const baseUrl = isApp ? 'https://monochrome.st' : origin;
    const safePath = path.startsWith('/') ? path : `/${path}`;
    return `${baseUrl}${safePath}`;
};
