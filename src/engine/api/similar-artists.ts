import { cleanString } from '@/lib/text';
import type { Artist } from '../types';
import { deezerArtistId } from './recommendations/recs';
import { dzList, interleave, settledPool, uniqueBy, type DzArtist } from './recommendations/deezer';
import { searchArtists } from './search';

const matchArtist = async (artist: DzArtist): Promise<Artist | null> => {
    const want = cleanString(artist.name);
    const candidates = await searchArtists(artist.name, { limit: 3 });
    return candidates.find((candidate) => cleanString(candidate.name) === want) ?? null;
};

const relatedTo = async (name: string): Promise<DzArtist[]> => {
    const id = await deezerArtistId(name);
    return id ? dzList<DzArtist>(`/artist/${id}/related?limit=12`) : [];
};

export const similarArtists = async (names: readonly string[], limit = 12): Promise<Artist[]> => {
    const exclude = new Set(names.map(cleanString));
    const related = interleave(await Promise.all(names.map(relatedTo))).filter((artist) => {
        const key = cleanString(artist.name);
        if (exclude.has(key)) return false;
        exclude.add(key);
        return true;
    });
    const matched = await settledPool(related.slice(0, Math.ceil(limit * 1.5)), 4, matchArtist);
    return uniqueBy(matched, (artist) => artist.id, limit);
};
