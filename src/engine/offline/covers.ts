const urls = new Map<string, string>();

export const offlineCoverUrl = (cover: string): string | undefined => urls.get(cover);

export const setOfflineCover = (cover: string, blob: Blob): void => {
    if (!urls.has(cover)) urls.set(cover, URL.createObjectURL(blob));
};

export const keepOfflineCovers = (used: ReadonlySet<string>): void => {
    for (const [cover, url] of urls) {
        if (used.has(cover)) continue;
        URL.revokeObjectURL(url);
        urls.delete(cover);
    }
};
