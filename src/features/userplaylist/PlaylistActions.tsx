import { ArrowUpDown, FileJson, FileSpreadsheet, Globe, Pencil, Share2, Trash2 } from 'lucide-react';
import { useLocation } from 'wouter';
import { playlistPlan } from '@/engine/downloads';
import { offlineSupported } from '@/engine/offline/files';
import type { Track, UserPlaylist } from '@/engine/types';
import { toggleOffline } from '@/features/offline/actions';
import { CollectionOfflineItem } from '@/features/offline/OfflineMenuItems';
import {
    CollectionActions,
    openEditPlaylist,
    shareLink,
    SIGN_IN_TO_SHARE,
    usePlayCollection,
    userPlaylistPath,
} from '@/features/shared';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { useDownloads } from '@/stores/downloads';
import { useLibrary } from '@/stores/library';
import { confirm, IconButton, Menu, MenuItem, MenuLabel, MenuSeparator, toast } from '@/ui';
import { exportPlaylist } from './exportPlaylist';
import { SORT_OPTIONS, type PlaylistSort } from './sort';

export interface PlaylistActionsProps {
    playlist: UserPlaylist;
    tracks: readonly Track[];
    owned: boolean;
    sort: PlaylistSort;
    onSortChange: (sort: PlaylistSort) => void;
}

const signedIn = () => useAuth.getState().user !== null;

const setPublic = async (playlist: UserPlaylist, isPublic: boolean) => {
    if (isPublic && !signedIn()) {
        toast(SIGN_IN_TO_SHARE);
        return;
    }
    try {
        await useLibrary.getState().updatePlaylist(playlist.id, { isPublic });
        toast.success(isPublic ? 'Playlist is now public' : 'Playlist is now private');
    } catch (error) {
        toast.error('Could not update playlist', { description: errorMessage(error) });
    }
};

interface OwnerMenuItemsProps {
    playlist: UserPlaylist;
    empty: boolean;
    onDelete: () => void;
}

function OwnerMenuItems({ playlist, empty, onDelete }: OwnerMenuItemsProps) {
    return (
        <>
            <MenuItem
                icon={<Globe />}
                checked={playlist.isPublic}
                onSelect={() => void setPublic(playlist, !playlist.isPublic)}
            >
                Public playlist
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<FileSpreadsheet />} disabled={empty} onSelect={() => exportPlaylist(playlist, 'csv')}>
                Export as CSV
            </MenuItem>
            <MenuItem icon={<FileJson />} disabled={empty} onSelect={() => exportPlaylist(playlist, 'json')}>
                Export as JSON
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger onSelect={onDelete}>
                Delete playlist
            </MenuItem>
        </>
    );
}

function SortMenu({ sort, onSortChange }: Pick<PlaylistActionsProps, 'sort' | 'onSortChange'>) {
    return (
        <Menu
            label="Sort tracks"
            trigger={(props) => (
                <IconButton {...props} label="Sort tracks" icon={<ArrowUpDown />} variant="ghost" round />
            )}
        >
            <MenuLabel>Sort by</MenuLabel>
            {SORT_OPTIONS.map((option) => (
                <MenuItem
                    key={option.value}
                    checked={sort === option.value}
                    onSelect={() => onSortChange(option.value)}
                >
                    {option.label}
                </MenuItem>
            ))}
        </Menu>
    );
}

export function PlaylistActions({ playlist, tracks, owned, sort, onSortChange }: PlaylistActionsProps) {
    const [, navigate] = useLocation();
    const source = { key: `userplaylist:${playlist.id}` };
    const playback = usePlayCollection(source, () => tracks);
    const path = userPlaylistPath(playlist.id);
    const empty = !tracks.length;

    const remove = async () => {
        const confirmed = await confirm({
            title: `Delete ${playlist.name}?`,
            description: 'This playlist will be permanently removed from your library.',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (!confirmed) return;
        await useLibrary.getState().deletePlaylist(playlist.id);
        toast(`Deleted ${playlist.name}`);
        navigate('/library');
    };

    return (
        <CollectionActions
            playback={playback}
            playLabel="Play"
            disabled={empty}
            onDownload={() =>
                void useDownloads
                    .getState()
                    .downloadCollection(playlistPlan(playlist.name, tracks, playlist.id), { cover: playlist.cover })
            }
            menu={
                (owned || offlineSupported) && (
                    <>
                        <CollectionOfflineItem
                            collection={source.key}
                            onSelect={() => void toggleOffline(tracks, playlist.name, source.key)}
                        />
                        {owned && <OwnerMenuItems playlist={playlist} empty={empty} onDelete={() => void remove()} />}
                    </>
                )
            }
            menuLabel={`More options for ${playlist.name}`}
        >
            <SortMenu sort={sort} onSortChange={onSortChange} />
            {(!owned || playlist.isPublic) && (
                <IconButton
                    label="Share"
                    icon={<Share2 />}
                    variant="ghost"
                    round
                    onClick={() =>
                        owned && !signedIn() ? toast(SIGN_IN_TO_SHARE) : void shareLink(playlist.name, path)
                    }
                />
            )}
            {owned && (
                <IconButton
                    label="Edit details"
                    icon={<Pencil />}
                    variant="ghost"
                    round
                    onClick={() => openEditPlaylist(playlist)}
                />
            )}
        </CollectionActions>
    );
}
