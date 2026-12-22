import { useTranslation } from 'react-i18next';
import { getArtist } from '@/engine/api/catalog';
import { similarAlbums, similarArtists } from '@/engine/api/discover';
import { filterAlbums, filterArtists } from '@/engine/storage/content-blocking';
import type { Album } from '@/engine/types';
import { CardShelf, renderAlbum, renderArtist, useQuery } from '@/features/shared';
import styles from './Album.module.css';

const MAX_RELATED = 12;

const related = (albums: readonly Album[], current: Album): Album[] =>
    filterAlbums(
        albums.filter(
            (album, index, all) =>
                album.id !== current.id && index === all.findIndex((other) => other.title === album.title)
        )
    ).slice(0, MAX_RELATED);

export function AlbumShelves({ album }: { album: Album }) {
    const { t } = useTranslation();
    const artistId = album.artist.id;
    const name = album.artist.name;
    const discography = useQuery(artistId ? `artist:${artistId}` : null, (signal) => getArtist(artistId, { signal }));
    const artists = useQuery(name ? `similar-artists:${name}` : null, async () =>
        filterArtists(await similarArtists(album.artist))
    );
    const albums = useQuery(name ? `similar-albums:${name}` : null, async () =>
        filterAlbums(await similarAlbums(album.artist))
    );
    const page = discography.data;
    const more = { ...discography, data: page && related(page.albums, album) };
    const eps = { ...discography, error: null, data: page && related(page.eps, album) };

    return (
        <div className={styles.shelves}>
            <CardShelf title={t('catalog.album.moreFrom', { name })} query={more} render={renderAlbum} />
            <CardShelf title={t('catalog.album.epsFrom', { name })} query={eps} render={renderAlbum} />
            <CardShelf title={t('catalog.similarArtists')} query={artists} render={renderArtist} round />
            <CardShelf title={t('catalog.album.similar')} query={albums} render={renderAlbum} />
        </div>
    );
}
