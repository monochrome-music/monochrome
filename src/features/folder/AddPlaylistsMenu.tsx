import { ListPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UserFolder, UserPlaylist } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { Button, Menu, MenuItem, MenuLabel, toast } from '@/ui';

const toggle = async (folder: UserFolder, playlist: UserPlaylist, inside: boolean) => {
    const library = useLibrary.getState();
    try {
        if (inside) await library.removePlaylistFromFolder(folder.id, playlist.id);
        else await library.addPlaylistToFolder(folder.id, playlist.id);
    } catch (error) {
        toast.error(i18n.t('library.folder.manage.updateFailed'), { description: errorMessage(error) });
    }
};

export function AddPlaylistsMenu({ folder }: { folder: UserFolder }) {
    const { t } = useTranslation();
    const playlists = useLibrary((state) => state.playlists);
    return (
        <Menu
            label={t('library.folder.manage.label')}
            trigger={(props) => (
                <Button {...props} variant="primary" pill icon={<ListPlus />}>
                    {t('library.folder.manage.add')}
                </Button>
            )}
        >
            <MenuLabel>{t('library.folder.manage.inFolder')}</MenuLabel>
            {playlists.length ? (
                playlists.map((playlist) => {
                    const inside = folder.playlists.includes(playlist.id);
                    return (
                        <MenuItem
                            key={playlist.id}
                            checked={inside}
                            keepOpen
                            onSelect={() => void toggle(folder, playlist, inside)}
                        >
                            {playlist.name}
                        </MenuItem>
                    );
                })
            ) : (
                <MenuItem disabled>{t('library.folder.manage.createFirst')}</MenuItem>
            )}
        </Menu>
    );
}
