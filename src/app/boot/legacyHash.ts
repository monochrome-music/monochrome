export const legacyHashPath = (hash: string): string | null => {
    const path = hash.slice(1);
    if (!path.includes('/') || /^[^/]*=/.test(path)) return null;
    return path.startsWith('/') ? path : `/${path}`;
};

export const redirectLegacyHash = (): void => {
    const path = legacyHashPath(window.location.hash);
    if (path) window.history.replaceState(null, '', path);
};
