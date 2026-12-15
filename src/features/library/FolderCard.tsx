import clsx from 'clsx';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { UserFolder } from '@/engine/types';
import { useSetting } from '@/stores/settings';
import { ContextMenu, MediaCard, MenuItem, MoreMenu, useContextMenu } from '@/ui';
import { FolderArt } from './FolderArt';
import { confirmDeleteFolder, folderCount, folderPath } from './folderActions';
import { acceptsDrop, dropIntoFolder } from './folderDrop';
import styles from './Library.module.css';

export function FolderCard({ folder, onEdit }: { folder: UserFolder; onEdit: () => void }) {
    const { t } = useTranslation();
    const [over, setOver] = useState(false);
    const compact = useSetting('compactAlbumCards');
    const context = useContextMenu();
    const label = t('library.folder.moreOptions', { name: folder.name });
    const items = (
        <>
            <MenuItem icon={<Pencil />} onSelect={onEdit}>
                {t('library.folder.rename')}
            </MenuItem>
            <MenuItem icon={<Trash2 />} danger onSelect={() => void confirmDeleteFolder(folder)}>
                {t('library.folder.delete')}
            </MenuItem>
        </>
    );

    return (
        <div
            className={clsx(styles.dropTarget, over && styles.dropping)}
            onDragOver={(event) => setOver(acceptsDrop(event, folder))}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
                setOver(false);
                void dropIntoFolder(event, folder);
            }}
        >
            <MediaCard
                compact={compact}
                title={folder.name}
                subtitle={folderCount(folder)}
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
