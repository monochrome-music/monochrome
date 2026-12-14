import { useTranslation } from 'react-i18next';
import { similarArtists } from '@/engine/api/similar-artists';
import { filterAlbums, filterArtists } from '@/engine/storage/content-blocking';
import type { Album, ArtistPage } from '@/engine/types';
import { AlbumCard, CardShelf, renderArtist, useQuery } from '@/features/shared';
import { yearOf } from '@/lib/format';
import { EmptyState, Shelf } from '@/ui';
import { releaseTypeLabel } from '../album/releaseType';
import { ArtistUnreleased } from './ArtistUnreleased';

const releaseYear = (album: Album) => yearOf(album.releaseDate) ?? '';

function ReleaseShelf({ title, albums }: { title: string; albums: Album[] }) {
    if (!albums.length) return null;
    return (
        <Shelf title={title}>
            {albums.map((album) => (
                <AlbumCard key={album.id} album={album} subtitle={releaseYear(album) || releaseTypeLabel(album.type)} />
            ))}
        </Shelf>
    );
}

export function ArtistDiscography({ page }: { page: ArtistPage }) {
    const { t } = useTranslation();
    const { artist } = page;
    const similar = useQuery(`similar-artists:${artist.name}`, async () =>
        filterArtists(await similarArtists([artist.name]))
    );
    const albums = filterAlbums(page.albums);
    const eps = filterAlbums(page.eps);
    const compilations = filterAlbums(page.compilations);

    return (
        <>
            {!albums.length && !eps.length && !compilations.length && (
                <EmptyState compact title={t('catalog.artist.noReleases')} />
            )}
            <ReleaseShelf title={t('common.nouns.albums')} albums={albums} />
            <ReleaseShelf title={t('catalog.artist.epsAndSingles')} albums={eps} />
            <ReleaseShelf title={t('catalog.artist.compilations')} albums={compilations} />
            <ArtistUnreleased name={artist.name} />
            <CardShelf title={t('catalog.similarArtists')} query={similar} render={renderArtist} round />
        </>
    );
}
