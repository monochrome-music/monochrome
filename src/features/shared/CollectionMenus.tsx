import {
    Heart,
    HeartOff,
    ListFilter,
    LogOut,
    Pencil,
    Pin,
    PinOff,
    Search,
    Trash2,
    UserRound,
    Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { albumCoverTarget, podcastCoverTarget } from '@/engine/covers';
import { albumPlan, playlistPlan } from '@/engine/downloads';
import type { Pinnable } from '@/engine/storage/pinned';
import type { Album, Artist, FavoriteItems, FavoriteKind, Mix, Playlist, Podcast, UserPlaylist } from '@/engine/types';
import { useIsFavorite, useLibrary } from '@/stores/library';
import { MenuItem, MenuSeparator } from '@/ui';
import { toggleLike } from './actions';
import { CollectionMenuItems } from './CollectionMenuItems';
import { BlockAlbumItem, BlockArtistItem, CopyLinkItem, OpenInNewTabItem } from './CommonMenuItems';
import { CustomCoverItems } from './CustomCoverItems';
import { deleteUserPlaylist } from './deletePlaylist';
import { openInHarmony } from './harmony';
import { loadAlbumTracks, loadUserPlaylistTracks } from './loaders';
import { openCollaborate, openEditPlaylist, openSmartPlaylist } from './modals';
import { albumPath, artistPath, podcastPath, userPlaylistPath } from './paths';

function SaveItem<K extends FavoriteKind>({ kind, item }: { kind: K; item: FavoriteItems[K] }) {
    const saved = useIsFavorite(kind, item.id);
    const { t } = useTranslation();
    return (
        <MenuItem icon={saved ? <HeartOff /> : <Heart />} onSelect={() => void toggleLike(kind, item)}>
            {saved ? t('shared.menu.removeFromLibrary') : t('shared.menu.saveToLibrary')}
        </MenuItem>
    );
}

function PinItem({ pin }: { pin: Pinnable }) {
    const pinned = useLibrary((state) => state.pinned.some((entry) => entry.id === pin.item.id));
    const { t } = useTranslation();
    return (
        <MenuItem icon={pinned ? <PinOff /> : <Pin />} onSelect={() => void useLibrary.getState().togglePinned(pin)}>
            {pinned ? t('shared.menu.unpin') : t('shared.menu.pin')}
        </MenuItem>
    );
}

export function AlbumMenu({ album }: { album: Album }) {
    const [, navigate] = useLocation();
    const { t } = useTranslation();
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
            <CustomCoverItems target={albumCoverTarget(album)} />
            {album.artist.id && (
                <MenuItem icon={<UserRound />} onSelect={() => navigate(artistPath(album.artist.id))}>
                    {t('common.actions.goToArtist')}
                </MenuItem>
            )}
            <MenuItem icon={<Search />} onSelect={() => void openInHarmony(album)}>
                {t('shared.menu.openInHarmony')}
            </MenuItem>
            <MenuSeparator />
            <BlockAlbumItem album={album} />
            {album.artist.id && <BlockArtistItem artist={album.artist} />}
        </>
    );
}

export function PodcastMenu({ podcast }: { podcast: Podcast }) {
    const path = podcastPath(podcast.id);
    return (
        <>
            <CustomCoverItems target={podcastCoverTarget(podcast)} />
            <MenuSeparator />
            <CopyLinkItem path={path} />
            <OpenInNewTabItem path={path} />
        </>
    );
}

export function PlaylistMenu({ playlist }: { playlist: Playlist }) {
    return <SaveItem kind="playlist" item={playlist} />;
}

export function MixMenu({ mix }: { mix: Mix }) {
    return <SaveItem kind="mix" item={mix} />;
}

export function CollaborateItem({ playlist }: { playlist: UserPlaylist }) {
    const { t } = useTranslation();
    if (playlist.smart) return null;
    const label = playlist.shared?.owner ? 'shared.collaborate.people' : 'shared.collaborate.peopleOnly';
    return (
        <MenuItem icon={<Users />} onSelect={() => openCollaborate(playlist.id)}>
            {t(playlist.shared ? label : 'shared.collaborate.action')}
        </MenuItem>
    );
}

export function UserPlaylistMenu({ playlist }: { playlist: UserPlaylist }) {
    const { t } = useTranslation();
    const member = playlist.shared && !playlist.shared.owner;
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
            {playlist.smart && (
                <MenuItem icon={<ListFilter />} onSelect={() => openSmartPlaylist(playlist)}>
                    {t('shared.smartPlaylist.editRules')}
                </MenuItem>
            )}
            <CollaborateItem playlist={playlist} />
            {!member && (
                <MenuItem icon={<Pencil />} onSelect={() => openEditPlaylist(playlist)}>
                    {t('shared.menu.editDetails')}
                </MenuItem>
            )}
            <MenuItem icon={member ? <LogOut /> : <Trash2 />} danger onSelect={() => void deleteUserPlaylist(playlist)}>
                {t(member ? 'shared.collaborate.leave' : 'shared.menu.deletePlaylist')}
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
