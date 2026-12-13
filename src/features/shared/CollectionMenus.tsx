import { Heart, HeartOff, Pencil, Pin, PinOff, Search, Trash2, UserRound } from 'lucide-react';
import { useLocation } from 'wouter';
import { albumPlan, playlistPlan } from '@/engine/downloads';
import type { Pinnable } from '@/engine/storage/pinned';
import type { Album, Artist, FavoriteItems, FavoriteKind, Mix, Playlist, UserPlaylist } from '@/engine/types';
import { useIsFavorite, useLibrary } from '@/stores/library';
import { confirm, MenuItem, MenuSeparator, toast } from '@/ui';
import { toggleLike } from './actions';
import { CollectionMenuItems } from './CollectionMenuItems';
import { BlockAlbumItem, BlockArtistItem, CopyLinkItem, OpenInNewTabItem } from './CommonMenuItems';
import { openInHarmony } from './harmony';
import { loadAlbumTracks, loadUserPlaylistTracks } from './loaders';
import { openEditPlaylist } from './modals';
import { albumPath, artistPath, userPlaylistPath } from './paths';

function SaveItem<K extends FavoriteKind>({ kind, item }: { kind: K; item: FavoriteItems[K] }) {
    const saved = useIsFavorite(kind, item.id);
    return (
        <MenuItem icon={saved ? <HeartOff /> : <Heart />} onSelect={() => void toggleLike(kind, item)}>
            {saved ? 'Remove from Library' : 'Save to Library'}
        </MenuItem>
    );
}

function PinItem({ pin }: { pin: Pinnable }) {
    const pinned = useLibrary((state) => state.pinned.some((entry) => entry.id === pin.item.id));
    return (
        <MenuItem icon={pinned ? <PinOff /> : <Pin />} onSelect={() => void useLibrary.getState().togglePinned(pin)}>
            {pinned ? 'Unpin' : 'Pin to sidebar'}
        </MenuItem>
    );
}

export function AlbumMenu({ album }: { album: Album }) {
    const [, navigate] = useLocation();
    return (
        <>
            <CollectionMenuItems
                source={{ key: `album:${album.id}` }}
                load={() => loadAlbumTracks(album)}
                path={albumPath(album.id)}
                plan={(tracks) => albumPlan(album, tracks)}
                cover={album.cover}
                radio
                offline={album.title}
            />
            <MenuSeparator />
            <SaveItem kind="album" item={album} />
            <PinItem pin={{ type: 'album', item: album }} />
            {album.artist.id && (
                <MenuItem icon={<UserRound />} onSelect={() => navigate(artistPath(album.artist.id))}>
                    Go to artist
                </MenuItem>
            )}
            <MenuItem icon={<Search />} onSelect={() => void openInHarmony(album)}>
                Open in Harmony
            </MenuItem>
            <MenuSeparator />
            <BlockAlbumItem album={album} />
            {album.artist.id && <BlockArtistItem artist={album.artist} />}
        </>
    );
}

export function PlaylistMenu({ playlist }: { playlist: Playlist }) {
    return <SaveItem kind="playlist" item={playlist} />;
}

export function MixMenu({ mix }: { mix: Mix }) {
    return <SaveItem kind="mix" item={mix} />;
}

const deleteUserPlaylist = async (playlist: UserPlaylist) => {
    const confirmed = await confirm({
        title: `Delete ${playlist.name}?`,
        description: 'This playlist will be permanently removed from your library.',
        confirmLabel: 'Delete',
        danger: true,
    });
    if (!confirmed) return;
    await useLibrary.getState().deletePlaylist(playlist.id);
    toast(`Deleted ${playlist.name}`);
};

export function UserPlaylistMenu({ playlist }: { playlist: UserPlaylist }) {
    return (
        <>
            <CollectionMenuItems
                source={{ key: `userplaylist:${playlist.id}` }}
                load={() => loadUserPlaylistTracks(playlist)}
                path={playlist.isPublic ? userPlaylistPath(playlist.id) : undefined}
                plan={(tracks) => playlistPlan(playlist.name, tracks, playlist.id)}
                cover={playlist.cover}
                offline={playlist.name}
            />
            <MenuSeparator />
            <PinItem pin={{ type: 'user-playlist', item: playlist }} />
            <MenuItem icon={<Pencil />} onSelect={() => openEditPlaylist(playlist)}>
                Edit details
            </MenuItem>
            <MenuItem icon={<Trash2 />} danger onSelect={() => void deleteUserPlaylist(playlist)}>
                Delete playlist
            </MenuItem>
        </>
    );
}

export function ArtistMenu({ artist }: { artist: Artist }) {
    const path = artistPath(artist.id);
    return (
        <>
            <SaveItem kind="artist" item={artist} />
            <PinItem pin={{ type: 'artist', item: artist }} />
            <MenuSeparator />
            <CopyLinkItem path={path} />
            <OpenInNewTabItem path={path} />
            <MenuSeparator />
            <BlockArtistItem artist={artist} />
        </>
    );
}
