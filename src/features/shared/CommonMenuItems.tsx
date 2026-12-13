import { Ban, ExternalLink, Link2, Trash2 } from 'lucide-react';
import { isAlbumBlocked, isArtistBlocked } from '@/engine/storage/content-blocking';
import type { ArtistRef } from '@/engine/types';
import { MenuItem, MenuSeparator } from '@/ui';
import { copyLink, openInNewTab } from './actions';
import { toggleAlbumBlock, toggleArtistBlock, type AlbumLike } from './blocking';

export function CopyLinkItem({ path }: { path: string }) {
    return (
        <MenuItem icon={<Link2 />} onSelect={() => void copyLink(path)}>
            Copy link
        </MenuItem>
    );
}

export function OpenInNewTabItem({ path }: { path: string }) {
    return (
        <MenuItem icon={<ExternalLink />} onSelect={() => openInNewTab(path)}>
            Open in new tab
        </MenuItem>
    );
}

export function BlockAlbumItem({ album }: { album: AlbumLike }) {
    return (
        <MenuItem icon={<Ban />} onSelect={() => toggleAlbumBlock(album)}>
            {isAlbumBlocked(album.id) ? 'Unblock album' : 'Block album'}
        </MenuItem>
    );
}

export function BlockArtistItem({ artist }: { artist: Pick<ArtistRef, 'id' | 'name'> }) {
    return (
        <MenuItem icon={<Ban />} onSelect={() => toggleArtistBlock(artist)}>
            {isArtistBlocked(artist.id) ? 'Unblock artist' : 'Block artist'}
        </MenuItem>
    );
}

export function RemoveFromPlaylistItem({ onSelect }: { onSelect: () => void }) {
    return (
        <>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger onSelect={onSelect}>
                Remove from playlist
            </MenuItem>
        </>
    );
}
