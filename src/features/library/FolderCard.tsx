import clsx from 'clsx';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { UserFolder } from '@/engine/types';
import { useSetting } from '@/stores/settings';
import { ContextMenu, MediaCard, MenuItem, MoreMenu, useContextMenu } from '@/ui';
import { FolderArt } from './FolderArt';
import { confirmDeleteFolder, folderPath, playlistCount } from './folderActions';
import { acceptsPlaylist, dropPlaylist } from './folderDrop';
import styles from './Library.module.css';

export function FolderCard({ folder, onEdit }: { folder: UserFolder; onEdit: () => void }) {
    const [over, setOver] = useState(false);
    const compact = useSetting('compactAlbumCards');
    const context = useContextMenu();
    const label = `More options for ${folder.name}`;
    const items = (
        <>
            <MenuItem icon={<Pencil />} onSelect={onEdit}>
                Rename folder
            </MenuItem>
            <MenuItem icon={<Trash2 />} danger onSelect={() => void confirmDeleteFolder(folder)}>
                Delete folder
            </MenuItem>
        </>
    );

    return (
        <div
            className={clsx(styles.dropTarget, over && styles.dropping)}
            onDragOver={(event) => setOver(acceptsPlaylist(event))}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
                setOver(false);
                void dropPlaylist(event, folder.id);
            }}
        >
            <MediaCard
                compact={compact}
                title={folder.name}
                subtitle={playlistCount(folder.playlists.length)}
                coverSlot={<FolderArt cover={folder.cover} />}
                href={folderPath(folder.id)}
                onContextMenu={context.onContextMenu}
                actions={
                    <MoreMenu label={label} placement="bottom-end" variant="glass" size="sm" round>
                        {items}
                    </MoreMenu>
                }
            />
            <ContextMenu state={context} label={label}>
                {items}
            </ContextMenu>
        </div>
    );
}
