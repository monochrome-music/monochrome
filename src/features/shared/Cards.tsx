import type { ReactNode } from 'react';
import type { Album, Artist, Mix, Playlist, Track, UserPlaylist } from '@/engine/types';
import { yearOf } from '@/lib/format';
import { getTrackArtists } from '@/lib/track';
import { useSetting } from '@/stores/settings';
import { ContextMenu, MediaCard, MoreMenu, useContextMenu, type MediaCardProps } from '@/ui';
import { ArtistLinks } from './ArtistLinks';
import { AlbumMenu, ArtistMenu, MixMenu, PlaylistMenu, UserPlaylistMenu } from './CollectionMenus';
import { loadAlbumTracks, loadUserPlaylistTracks } from './loaders';
import { albumPath, artistPath, coverSrc, trackLinkPath, trackTitle, userPlaylistPath } from './paths';
import { TrackMenu } from './TrackMenu';
import { usePlayCollection } from './usePlayCollection';

type MenuCardProps = Omit<MediaCardProps, 'actions' | 'onContextMenu'> & { menu: ReactNode; menuLabel: string };

function MenuCard({ menu, menuLabel, ...card }: MenuCardProps) {
    const context = useContextMenu();
    const compact = useSetting(card.round ? 'compactArtistCards' : 'compactAlbumCards');
    return (
        <>
            <MediaCard
                {...card}
                compact={compact}
                onContextMenu={context.onContextMenu}
                actions={
                    <MoreMenu label={menuLabel} placement="bottom-end" variant="glass" size="sm" round>
                        {menu}
                    </MoreMenu>
                }
            />
            <ContextMenu state={context} label={menuLabel}>
                {menu}
            </ContextMenu>
        </>
    );
}

export function AlbumCard({ album, subtitle }: { album: Album; subtitle?: ReactNode }) {
    const playback = usePlayCollection({ key: `album:${album.id}` }, () => loadAlbumTracks(album));
    const year = yearOf(album.releaseDate);
    return (
        <MenuCard
            title={album.title}
            subtitle={
                subtitle ?? (
                    <>
                        {year && `${year} · `}
                        <ArtistLinks inline artists={album.artists.length ? album.artists : [album.artist]} />
                    </>
                )
            }
            cover={coverSrc(album.cover)}
            href={albumPath(album.id)}
            onPlay={playback.toggle}
            isPlaying={playback.playing}
            menu={<AlbumMenu album={album} />}
            menuLabel={`More options for ${album.title}`}
        />
    );
}

export function ArtistCard({ artist }: { artist: Artist }) {
    return (
        <MenuCard
            title={artist.name}
            subtitle="Artist"
            cover={coverSrc(artist.picture)}
            href={artistPath(artist.id)}
            round
            menu={<ArtistMenu artist={artist} />}
            menuLabel={`More options for ${artist.name}`}
        />
    );
}

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
    return (
        <MenuCard
            title={playlist.title}
            subtitle={playlist.creator ?? 'Playlist'}
            cover={coverSrc(playlist.image)}
            menu={<PlaylistMenu playlist={playlist} />}
            menuLabel={`More options for ${playlist.title}`}
        />
    );
}

export function MixCard({ mix }: { mix: Mix }) {
    return (
        <MenuCard
            title={mix.title}
            subtitle={mix.subTitle ?? 'Mix'}
            cover={coverSrc(mix.cover)}
            menu={<MixMenu mix={mix} />}
            menuLabel={`More options for ${mix.title}`}
        />
    );
}

export function UserPlaylistCard({ playlist }: { playlist: UserPlaylist }) {
    const playback = usePlayCollection({ key: `userplaylist:${playlist.id}` }, () => loadUserPlaylistTracks(playlist));
    return (
        <MenuCard
            title={playlist.name}
            subtitle={`${playlist.numberOfTracks} ${playlist.numberOfTracks === 1 ? 'track' : 'tracks'}`}
            cover={playlist.cover ? coverSrc(playlist.cover) : undefined}
            collage={playlist.cover ? undefined : playlist.images.map((image) => coverSrc(image, 160))}
            href={userPlaylistPath(playlist.id)}
            onPlay={playlist.numberOfTracks ? playback.toggle : undefined}
            isPlaying={playback.playing}
            menu={<UserPlaylistMenu playlist={playlist} />}
            menuLabel={`More options for ${playlist.name}`}
        />
    );
}

export function TrackCard({ track, onPlay, playing }: { track: Track; onPlay: () => void; playing: boolean }) {
    const year = yearOf(track.album?.releaseDate);
    const title = trackTitle(track);
    return (
        <MenuCard
            title={title}
            subtitle={`${getTrackArtists(track)}${year ? ` • ${year}` : ''}`}
            cover={coverSrc(track.album?.cover)}
            href={trackLinkPath(track) ?? undefined}
            onPlay={onPlay}
            isPlaying={playing}
            menu={<TrackMenu track={track} />}
            menuLabel={`More options for ${title}`}
        />
    );
}
