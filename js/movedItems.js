/**
 * Catalog IDs change when the upstream source moves, which breaks saved and curated links.
 * The title and artist name still identify the same album or artist, so it can be found again by search.
 */

const normalise = (value) =>
    String(value ?? '')
        .normalize('NFKD')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '');

const sameId = (item, id) => String(item?.id) === String(id);

/** Finds the stored metadata for an ID among saved items and Editor's Picks. */
export function findKnownItem(type, id, { savedAlbums = [], savedArtists = [], picks = [] }) {
    const albums = [...savedAlbums, ...picks.filter((pick) => pick.type === 'album')];
    if (type === 'album') return albums.find((album) => sameId(album, id)) ?? null;
    return [...savedArtists, ...albums.map((album) => album.artist)].find((artist) => sameId(artist, id)) ?? null;
}

/** Searches the catalog for the same album or artist and returns it, or null without an exact match. */
export async function findMovedItem(type, knownItem, api) {
    const artistName = type === 'album' ? knownItem.artist?.name : knownItem.name;
    if (!artistName) return null;

    if (type === 'artist') {
        const { items } = await api.searchArtists(artistName);
        return items.find((artist) => normalise(artist.name) === normalise(artistName)) ?? null;
    }

    const { items } = await api.searchAlbums(`${knownItem.title} ${artistName}`);
    return (
        items.find(
            (album) =>
                normalise(album.title) === normalise(knownItem.title) &&
                normalise(album.artist?.name ?? album.artists?.[0]?.name) === normalise(artistName)
        ) ?? null
    );
}
