import { ListPlus } from 'lucide-react';
import type { UserFolder, UserPlaylist } from '@/engine/types';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { Button, Menu, MenuItem, MenuLabel, toast } from '@/ui';

const toggle = async (folder: UserFolder, playlist: UserPlaylist, inside: boolean) => {
    const library = useLibrary.getState();
    try {
        if (inside) await library.removePlaylistFromFolder(folder.id, playlist.id);
        else await library.addPlaylistToFolder(folder.id, playlist.id);
    } catch (error) {
        toast.error('Could not update folder', { description: errorMessage(error) });
    }
};

export function AddPlaylistsMenu({ folder }: { folder: UserFolder }) {
    const playlists = useLibrary((state) => state.playlists);
    return (
        <Menu
            label="Manage playlists"
            trigger={(props) => (
                <Button {...props} variant="primary" pill icon={<ListPlus />}>
                    Add playlists
                </Button>
            )}
        >
            <MenuLabel>Playlists in this folder</MenuLabel>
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
                <MenuItem disabled>Create a playlist first</MenuItem>
            )}
        </Menu>
    );
}
