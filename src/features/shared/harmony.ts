import { openAuthWindow } from '@/engine/desktop';
import { getAlbum } from '@/engine/api/catalog';
import type { Album } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { toast } from '@/ui';

export const harmonyUrl = (gtin: string): string =>
    `https://harmony.pulsewidth.org.uk/release?url=&gtin=${encodeURIComponent(gtin)}&region=&musicbrainz=&deezer=&itunes=&spotify=&beatport=`;

export const openInHarmony = async (album: Album): Promise<void> => {
    const tab = openAuthWindow();
    try {
        const gtin = album.upc ?? (await getAlbum(album.id)).album.upc ?? '';
        if (tab) tab.location.href = harmonyUrl(gtin);
    } catch (error) {
        tab?.close();
        toast.error(i18n.t('shared.menu.harmonyFailed'), { description: errorMessage(error) });
    }
};
