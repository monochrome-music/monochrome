import { FolderPlus, ListFilter, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { openCreatePlaylist, openFolderForm, openSmartPlaylist, UserPlaylistCard } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { Button, MediaCardSkeleton, MediaGrid, Section } from '@/ui';
import { CreateCard } from './CreateCard';
import { FolderCard } from './FolderCard';
import { PLAYLIST_DRAG_TYPE } from './folderDrop';
import styles from './Library.module.css';

export function MyPlaylists({ loaded }: { loaded: boolean }) {
    const { t } = useTranslation();
    const folders = useLibrary((state) => state.folders).filter((folder) => folder.kind !== 'album');
    const playlists = useLibrary((state) => state.playlists);
    const foldered = new Set(folders.flatMap((folder) => folder.playlists));
    const loose = playlists.filter((playlist) => !foldered.has(playlist.id));

    return (
        <Section
            title={t('library.myPlaylists.title')}
            actions={
                <>
                    <Button size="sm" variant="ghost" icon={<FolderPlus />} onClick={() => openFolderForm()}>
                        {t('library.myPlaylists.newFolder')}
                    </Button>
                    <Button size="sm" variant="ghost" icon={<ListFilter />} onClick={() => openSmartPlaylist()}>
                        {t('library.myPlaylists.newSmartPlaylist')}
                    </Button>
                    <Button size="sm" variant="secondary" icon={<Plus />} onClick={() => openCreatePlaylist()}>
                        {t('library.myPlaylists.newPlaylist')}
                    </Button>
                </>
            }
        >
            <MediaGrid>
                {loaded ? (
                    <>
                        {folders.map((folder) => (
                            <FolderCard key={folder.id} folder={folder} onEdit={() => openFolderForm(folder)} />
                        ))}
                        {loose.map((playlist) => (
                            <div
                                key={playlist.id}
                                className={styles.draggable}
                                draggable
                                onDragStart={(event) => {
                                    event.dataTransfer.setData(PLAYLIST_DRAG_TYPE, playlist.id);
                                    event.dataTransfer.effectAllowed = 'copy';
                                }}
                            >
                                <UserPlaylistCard playlist={playlist} />
                            </div>
                        ))}
                        {!folders.length && !playlists.length && (
                            <CreateCard
                                icon={<Plus />}
                                title={t('library.myPlaylists.create')}
                                onClick={() => openCreatePlaylist()}
                            />
                        )}
                    </>
                ) : (
                    Array.from({ length: 4 }, (_, index) => <MediaCardSkeleton key={index} />)
                )}
            </MediaGrid>
        </Section>
    );
}
