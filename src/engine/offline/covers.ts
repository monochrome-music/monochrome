import { RequestDeduper } from '@/engine/api/cache';
import { runPool } from '@/lib/async';
import { fileUrl, readFile, writeFile } from './files';
import { coverFileOf, type OfflineEntry } from './model';

type Artwork = Pick<OfflineEntry, 'cover' | 'coverFile'>;

const COVER_READS = 6;
const urls = new Map<string, string>();
const downloads = new RequestDeduper();

export const offlineCoverUrl = (cover: string): string | undefined => urls.get(cover);

export const restoreOfflineCovers = async (entries: readonly Artwork[]): Promise<void> => {
    const files = new Map<string, string>();
    for (const { cover, coverFile } of entries) {
        if (cover && coverFile && !urls.has(cover)) files.set(cover, coverFile);
    }
    await runPool([...files], COVER_READS, async ([cover, file]) => {
        try {
            const nativeUrl = await fileUrl(file);
            urls.set(cover, nativeUrl ?? URL.createObjectURL(await readFile(file)));
        } catch {
            // Missing artwork should not prevent the audio library from loading.
        }
    });
};

export const saveOfflineCover = async (cover: string, url: string): Promise<Artwork> => {
    const coverFile = coverFileOf(cover);
    if (urls.has(cover)) return { cover, coverFile };
    if (!/^https?:/i.test(url)) return {};
    return downloads.run(cover, async () => {
        try {
            const response = await fetch(url);
            if (!response.ok) return {};
            const blob = await response.blob();
            await writeFile(coverFile, blob);
            urls.set(cover, URL.createObjectURL(blob));
            return { cover, coverFile };
        } catch {
            return {};
        }
    });
};

export const keepOfflineCovers = (used: ReadonlySet<string>): void => {
    for (const [cover, url] of urls) {
        if (used.has(cover)) continue;
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        urls.delete(cover);
    }
};
