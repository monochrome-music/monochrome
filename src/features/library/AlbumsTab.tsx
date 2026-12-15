import { Disc3, FolderPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AlbumCard, NoMatches, openFolderForm } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { Button, CardGridSkeleton, EmptyState, MediaGrid } from '@/ui';
import { FolderCard } from './FolderCard';
import { ALBUM_DRAG_TYPE } from './folderDrop';
import styles from './Library.module.css';
import { matchQuery } from './matchQuery';

export function AlbumsTab({ loaded, query }: { loaded: boolean; query: string }) {
    const { t } = useTranslation();
    const albums = useLibrary((state) => state.favorites.album);
    const folders = useLibrary((state) => state.folders).filter((folder) => folder.kind === 'album');

    if (!loaded) return <CardGridSkeleton />;
    if (!albums.length && !folders.length)
        return <EmptyState icon={<Disc3 />} title={t('library.favorites.emptyAlbums')} />;

    const foldered = new Set(folders.flatMap((folder) => folder.albums ?? []));
    const shownFolders = folders.filter((folder) => matchQuery(query, folder.name));
    const shownAlbums = albums.filter((album) =>
        query ? matchQuery(query, album.title, album.artist.name) : !foldered.has(album.id)
    );

    return (
        <>
            <div className={styles.listActions}>
                <Button size="sm" variant="ghost" icon={<FolderPlus />} onClick={() => openFolderForm(null, 'album')}>
                    {t('library.myPlaylists.newFolder')}
                </Button>
            </div>
            {shownFolders.length || shownAlbums.length ? (
                <MediaGrid>
                    {shownFolders.map((folder) => (
                        <FolderCard key={folder.id} folder={folder} onEdit={() => openFolderForm(folder)} />
                    ))}
                    {shownAlbums.map((album) => (
                        <div
                            key={album.id}
                            className={styles.draggable}
                            draggable
                            onDragStart={(event) => {
                                event.dataTransfer.setData(ALBUM_DRAG_TYPE, album.id);
                                event.dataTransfer.effectAllowed = 'copy';
                            }}
                        >
                            <AlbumCard album={album} />
                        </div>
                    ))}
                </MediaGrid>
            ) : (
                <NoMatches />
            )}
        </>
    );
}
