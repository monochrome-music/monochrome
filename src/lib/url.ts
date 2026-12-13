const PUBLIC_ORIGIN = 'https://monochrome.st';

export const shareUrl = (path: string): string => {
    const base = /^https?:/.test(location.origin) ? location.origin : PUBLIC_ORIGIN;
    return `${base}${path.startsWith('/') ? path : `/${path}`}`;
};

export const copyText = async (text: string): Promise<boolean> => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
};
