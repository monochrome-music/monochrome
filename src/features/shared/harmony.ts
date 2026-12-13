import { getAlbum } from '@/engine/api/catalog';
import type { Album } from '@/engine/types';
import { errorMessage } from '@/lib/error';
import { toast } from '@/ui';

export const harmonyUrl = (gtin: string): string =>
    `https://harmony.pulsewidth.org.uk/release?url=&gtin=${encodeURIComponent(gtin)}&region=&musicbrainz=&deezer=&itunes=&spotify=&beatport=`;

export const openInHarmony = async (album: Album): Promise<void> => {
    const tab = window.open('', '_blank');
    try {
        const gtin = album.upc ?? (await getAlbum(album.id)).album.upc ?? '';
        if (tab) tab.location.href = harmonyUrl(gtin);
    } catch (error) {
        tab?.close();
        toast.error('Could not open Harmony', { description: errorMessage(error) });
    }
};
