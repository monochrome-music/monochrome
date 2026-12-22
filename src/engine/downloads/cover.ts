import { COVER_PLACEHOLDER, imageUrl } from '@/engine/api/images';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import { imageMimeType } from '@/lib/audio-format';
import type { TagCover } from './taglib';

const SOURCE_SIZES = [80, 160, 320, 640, 1280];
const cache = new Map<string, Promise<Blob | null>>();

const requestedCoverSize = (): number => {
    const size = parseInt(getSetting(SETTINGS.coverArtSize).split('x')[0] ?? '', 10);
    return Number.isFinite(size) && size > 0 ? size : 1280;
};

const fitToSize = async (blob: Blob, size: number): Promise<Blob> => {
    const bitmap = await createImageBitmap(blob);
    try {
        if (bitmap.width <= size && bitmap.height <= size) return blob;
        const canvas = new OffscreenCanvas(size, size);
        const context = canvas.getContext('2d');
        if (!context) return blob;
        context.drawImage(bitmap, 0, 0, size, size);
        return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    } finally {
        bitmap.close();
    }
};

const load = async (url: string, size: number, signal?: AbortSignal): Promise<Blob | null> => {
    const response = await fetch(url, signal ? { signal } : {});
    if (!response.ok) return null;
    const blob = await response.blob();
    return fitToSize(blob, size).catch(() => blob);
};

export const getCoverBlob = (
    coverId: string | null | undefined,
    signal?: AbortSignal,
    custom?: Blob
): Promise<Blob | null> => {
    const size = requestedCoverSize();
    if (custom) return fitToSize(custom, size).catch(() => custom);
    const url = imageUrl(coverId, SOURCE_SIZES.find((candidate) => candidate >= size) ?? 1280);
    if (url === COVER_PLACEHOLDER) return Promise.resolve(null);
    const key = `${url}-${size}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const pending = load(url, size, signal).catch(() => null);
    cache.set(key, pending);
    pending.then((blob) => blob ?? cache.delete(key)).catch(() => undefined);
    return pending;
};

export const coverForTags = async (blob: Blob | null): Promise<TagCover | undefined> => {
    if (!blob) return undefined;
    const data = new Uint8Array(await blob.arrayBuffer());
    return { data, type: imageMimeType(data) };
};
