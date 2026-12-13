import type { Album, Artist } from '@/engine/types';
import { AlbumCard, ArtistCard } from './Cards';

export const renderAlbum = (album: Album) => <AlbumCard key={album.id} album={album} />;

export const renderArtist = (artist: Artist) => <ArtistCard key={artist.id} artist={artist} />;
