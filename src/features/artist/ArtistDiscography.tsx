import { similarArtists } from '@/engine/api/similar-artists';
import { filterAlbums, filterArtists } from '@/engine/storage/content-blocking';
import type { Album, ArtistPage } from '@/engine/types';
import { AlbumCard, CardShelf, renderArtist, useQuery } from '@/features/shared';
import { yearOf } from '@/lib/format';
import { EmptyState, Shelf } from '@/ui';
import { ArtistUnreleased } from './ArtistUnreleased';

const releaseYear = (album: Album) => yearOf(album.releaseDate) ?? '';

function ReleaseShelf({ title, albums }: { title: string; albums: Album[] }) {
    if (!albums.length) return null;
    return (
        <Shelf title={title}>
            {albums.map((album) => (
                <AlbumCard key={album.id} album={album} subtitle={releaseYear(album) || album.type} />
            ))}
        </Shelf>
    );
}

export function ArtistDiscography({ page }: { page: ArtistPage }) {
    const { artist } = page;
    const similar = useQuery(`similar-artists:${artist.name}`, async () =>
        filterArtists(await similarArtists([artist.name]))
    );
    const albums = filterAlbums(page.albums);
    const eps = filterAlbums(page.eps);
    const compilations = filterAlbums(page.compilations);

    return (
        <>
            {!albums.length && !eps.length && !compilations.length && <EmptyState compact title="No releases found" />}
            <ReleaseShelf title="Albums" albums={albums} />
            <ReleaseShelf title="EPs and Singles" albums={eps} />
            <ReleaseShelf title="Compilations" albums={compilations} />
            <ArtistUnreleased name={artist.name} />
            <CardShelf title="Similar Artists" query={similar} render={renderArtist} round />
        </>
    );
}
