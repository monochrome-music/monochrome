import {
    ArrowUpDown,
    FileJson,
    FileSpreadsheet,
    Globe,
    ListFilter,
    LogOut,
    Pencil,
    RefreshCw,
    Share2,
    Trash2,
    Unlink,
    Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { playlistPlan } from '@/engine/downloads';
import { offlineSupported } from '@/engine/offline/files';
import type { Track, UserPlaylist } from '@/engine/types';
import { toggleOffline } from '@/features/offline/actions';
import { CollectionOfflineItem } from '@/features/offline/OfflineMenuItems';
import {
    CollaborateItem,
    CollectionActions,
    deleteUserPlaylist,
    openCollaborate,
    openEditPlaylist,
    openSmartPlaylist,
    shareLink,
    SIGN_IN_TO_SHARE,
    usePlayCollection,
    userPlaylistPath,
} from '@/features/shared';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { useDownloads } from '@/stores/downloads';
import { useLibrary } from '@/stores/library';
import { IconButton, Menu, MenuItem, MenuLabel, MenuSeparator, toast } from '@/ui';
import { checkNow, stopChecking, useLinkCheck } from './linkCheck';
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
        toast.success(i18n.t(isPublic ? 'library.userPlaylist.nowPublic' : 'library.userPlaylist.nowPrivate'));
    } catch (error) {
        toast.error(i18n.t('library.userPlaylist.updateFailed'), { description: errorMessage(error) });
    }
};

interface OwnerMenuItemsProps {
    playlist: UserPlaylist;
    empty: boolean;
    onDelete: () => void;
}

function OwnerMenuItems({ playlist, empty, onDelete }: OwnerMenuItemsProps) {
    const { t } = useTranslation();
    const member = playlist.shared && !playlist.shared.owner;
    return (
        <>
            <CollaborateItem playlist={playlist} />
            {!member && (
                <MenuItem
                    icon={<Globe />}
                    checked={playlist.isPublic}
                    onSelect={() => void setPublic(playlist, !playlist.isPublic)}
                >
                    {t('library.userPlaylist.menu.public')}
                </MenuItem>
            )}
            {playlist.link && (
                <MenuItem icon={<Unlink />} onSelect={() => void stopChecking(playlist)}>
                    {t('library.userPlaylist.link.stop')}
                </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem icon={<FileSpreadsheet />} disabled={empty} onSelect={() => exportPlaylist(playlist, 'csv')}>
                {t('library.userPlaylist.menu.exportCsv')}
            </MenuItem>
            <MenuItem icon={<FileJson />} disabled={empty} onSelect={() => exportPlaylist(playlist, 'json')}>
                {t('library.userPlaylist.menu.exportJson')}
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={member ? <LogOut /> : <Trash2 />} danger onSelect={onDelete}>
                {t(member ? 'shared.collaborate.leave' : 'library.userPlaylist.menu.delete')}
            </MenuItem>
        </>
    );
}

function SortMenu({ playlist, sort, onSortChange }: Pick<PlaylistActionsProps, 'playlist' | 'sort' | 'onSortChange'>) {
    const { t } = useTranslation();
    return (
        <Menu
            label={t('library.userPlaylist.sort.label')}
            trigger={(props) => (
                <IconButton
                    {...props}
                    label={t('library.userPlaylist.sort.label')}
                    icon={<ArrowUpDown />}
                    variant="ghost"
                    round
                />
            )}
        >
            <MenuLabel>{t('library.userPlaylist.sort.by')}</MenuLabel>
            {SORT_OPTIONS.filter(({ value }) => value !== 'recent' || !playlist.smart).map((option) => (
                <MenuItem
                    key={option.value}
                    checked={sort === option.value}
                    onSelect={() => onSortChange(option.value)}
                >
                    {t(option.label)}
                </MenuItem>
            ))}
        </Menu>
    );
}

export function PlaylistActions({ playlist, tracks, owned, sort, onSortChange }: PlaylistActionsProps) {
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    const source = { key: `userplaylist:${playlist.id}` };
    const playback = usePlayCollection(source, () => tracks);
    const path = userPlaylistPath(playlist.id);
    const empty = !tracks.length;
    const checking = useLinkCheck((state) => state.checking === playlist.id);

    const remove = async () => {
        if (await deleteUserPlaylist(playlist)) navigate('/library');
    };

    return (
        <CollectionActions
            playback={playback}
            playLabel={t('common.actions.play')}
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
                            tracks={tracks}
                            onSelect={() => void toggleOffline(tracks, playlist.name, source.key)}
                        />
                        {owned && <OwnerMenuItems playlist={playlist} empty={empty} onDelete={() => void remove()} />}
                    </>
                )
            }
            menuLabel={t('library.userPlaylist.moreOptions', { name: playlist.name })}
        >
            <SortMenu playlist={playlist} sort={sort} onSortChange={onSortChange} />
            {owned && playlist.link && (
                <IconButton
                    label={t('library.userPlaylist.link.check')}
                    icon={<RefreshCw />}
                    variant="ghost"
                    round
                    disabled={checking}
                    onClick={() => void checkNow(playlist)}
                />
            )}
            {(!owned || playlist.isPublic) && (
                <IconButton
                    label={t('common.actions.share')}
                    icon={<Share2 />}
                    variant="ghost"
                    round
                    onClick={() =>
                        owned && !signedIn() ? toast(SIGN_IN_TO_SHARE) : void shareLink(playlist.name, path)
                    }
                />
            )}
            {owned && playlist.shared && (
                <IconButton
                    label={t(playlist.shared.owner ? 'shared.collaborate.people' : 'shared.collaborate.peopleOnly')}
                    icon={<Users />}
                    variant="ghost"
                    round
                    onClick={() => openCollaborate(playlist.id)}
                />
            )}
            {owned && playlist.smart && (
                <IconButton
                    label={t('shared.smartPlaylist.editRules')}
                    icon={<ListFilter />}
                    variant="ghost"
                    round
                    onClick={() => openSmartPlaylist(playlist)}
                />
            )}
            {owned && playlist.shared?.owner !== false && (
                <IconButton
                    label={t('library.userPlaylist.editDetails')}
                    icon={<Pencil />}
                    variant="ghost"
                    round
                    onClick={() => openEditPlaylist(playlist)}
                />
            )}
        </CollectionActions>
    );
}
