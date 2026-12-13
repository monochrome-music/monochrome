import { FolderPlus, Plus } from 'lucide-react';
import { openCreatePlaylist, openFolderForm, UserPlaylistCard } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { Button, MediaCardSkeleton, MediaGrid, Section } from '@/ui';
import { CreateCard } from './CreateCard';
import { FolderCard } from './FolderCard';
import { PLAYLIST_DRAG_TYPE } from './folderDrop';
import styles from './Library.module.css';

export function MyPlaylists({ loaded }: { loaded: boolean }) {
    const folders = useLibrary((state) => state.folders);
    const playlists = useLibrary((state) => state.playlists);
    const foldered = new Set(folders.flatMap((folder) => folder.playlists));
    const loose = playlists.filter((playlist) => !foldered.has(playlist.id));

    return (
        <Section
            title="My Playlists"
            actions={
                <>
                    <Button size="sm" variant="ghost" icon={<FolderPlus />} onClick={() => openFolderForm()}>
                        New folder
                    </Button>
                    <Button size="sm" variant="secondary" icon={<Plus />} onClick={() => openCreatePlaylist()}>
                        New playlist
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
                            <CreateCard icon={<Plus />} title="Create playlist" onClick={() => openCreatePlaylist()} />
                        )}
                    </>
                ) : (
                    Array.from({ length: 4 }, (_, index) => <MediaCardSkeleton key={index} />)
                )}
            </MediaGrid>
        </Section>
    );
}
