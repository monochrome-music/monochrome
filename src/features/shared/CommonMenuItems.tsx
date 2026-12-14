import { Ban, ExternalLink, Link2, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isAlbumBlocked, isArtistBlocked } from '@/engine/storage/content-blocking';
import type { ArtistRef } from '@/engine/types';
import { MenuItem, MenuSeparator } from '@/ui';
import { copyLink, openInNewTab } from './actions';
import { toggleAlbumBlock, toggleArtistBlock, type AlbumLike } from './blocking';

export function CopyLinkItem({ path }: { path: string }) {
    const { t } = useTranslation();
    return (
        <MenuItem icon={<Link2 />} onSelect={() => void copyLink(path)}>
            {t('common.actions.copyLink')}
        </MenuItem>
    );
}

export function OpenInNewTabItem({ path }: { path: string }) {
    const { t } = useTranslation();
    return (
        <MenuItem icon={<ExternalLink />} onSelect={() => openInNewTab(path)}>
            {t('shared.menu.openInNewTab')}
        </MenuItem>
    );
}

export function BlockAlbumItem({ album }: { album: AlbumLike }) {
    const { t } = useTranslation();
    return (
        <MenuItem icon={<Ban />} onSelect={() => toggleAlbumBlock(album)}>
            {isAlbumBlocked(album.id) ? t('shared.menu.unblockAlbum') : t('shared.menu.blockAlbum')}
        </MenuItem>
    );
}

export function BlockArtistItem({ artist }: { artist: Pick<ArtistRef, 'id' | 'name'> }) {
    const { t } = useTranslation();
    return (
        <MenuItem icon={<Ban />} onSelect={() => toggleArtistBlock(artist)}>
            {isArtistBlocked(artist.id) ? t('shared.menu.unblockArtist') : t('shared.menu.blockArtist')}
        </MenuItem>
    );
}

export function RemoveFromPlaylistItem({ onSelect }: { onSelect: () => void }) {
    const { t } = useTranslation();
    return (
        <>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger onSelect={onSelect}>
                {t('shared.menu.removeFromPlaylist')}
            </MenuItem>
        </>
    );
}
