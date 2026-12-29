import { generateFullCSV, generateFullJSON } from '@/engine/downloads/export';
import { CSV_BOM } from '@/lib/csv';
import { saveBlob } from '@/engine/downloads/media';
import type { UserPlaylist } from '@/engine/types';
import { sanitizeForFilename } from '@/lib/template';

export const exportPlaylist = (playlist: UserPlaylist, format: 'csv' | 'json'): void => {
    const body =
        format === 'csv' ? CSV_BOM + generateFullCSV(playlist.tracks) : generateFullJSON(playlist, playlist.tracks);
    const type = format === 'csv' ? 'text/csv' : 'application/json';
    saveBlob(new Blob([body], { type }), `${sanitizeForFilename(playlist.name) || 'playlist'}.${format}`);
};
