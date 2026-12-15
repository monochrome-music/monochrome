import { ListPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Id, UserFolder } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { Button, Menu, MenuItem, MenuLabel, toast } from '@/ui';

const toggle = async (folder: UserFolder, albumId: Id, inside: boolean) => {
    const library = useLibrary.getState();
    try {
        if (inside) await library.removeAlbumFromFolder(folder.id, albumId);
        else await library.addAlbumToFolder(folder.id, albumId);
    } catch (error) {
        toast.error(i18n.t('library.folder.manage.updateFailed'), { description: errorMessage(error) });
    }
};

export function AddAlbumsMenu({ folder }: { folder: UserFolder }) {
    const { t } = useTranslation();
    const albums = useLibrary((state) => state.favorites.album);
    const ids = folder.albums ?? [];
    return (
        <Menu
            label={t('library.albumFolder.manage')}
            trigger={(props) => (
                <Button {...props} variant="primary" pill icon={<ListPlus />}>
                    {t('library.albumFolder.add')}
                </Button>
            )}
        >
            <MenuLabel>{t('library.albumFolder.inFolder')}</MenuLabel>
            {albums.length ? (
                albums.map((album) => {
                    const inside = ids.includes(album.id);
                    return (
                        <MenuItem
                            key={album.id}
                            checked={inside}
                            keepOpen
                            onSelect={() => void toggle(folder, album.id, inside)}
                        >
                            {`${album.title} · ${album.artist.name}`}
                        </MenuItem>
                    );
                })
            ) : (
                <MenuItem disabled>{t('library.albumFolder.likeFirst')}</MenuItem>
            )}
        </Menu>
    );
}
