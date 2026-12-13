import { FolderOpen, Pencil, Trash2 } from 'lucide-react';
import { useLocation, useParams } from 'wouter';
import type { UserFolder, UserPlaylist } from '@/engine/types';
import { FolderArt } from '@/features/library/FolderArt';
import { confirmDeleteFolder, playlistCount } from '@/features/library/folderActions';
import { NotFound, openFolderForm, UserPlaylistCard } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { ButtonLink, EmptyState, IconButton, MediaGrid, PageHeader, PageSkeleton } from '@/ui';
import { AddPlaylistsMenu } from './AddPlaylistsMenu';

const createdOn = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

function FolderActions({ folder }: { folder: UserFolder }) {
    const [, navigate] = useLocation();
    const remove = async () => {
        if (await confirmDeleteFolder(folder)) navigate('/library');
    };
    return (
        <>
            <AddPlaylistsMenu folder={folder} />
            <IconButton
                label="Rename folder"
                icon={<Pencil />}
                variant="outline"
                onClick={() => openFolderForm(folder)}
            />
            <IconButton label="Delete folder" icon={<Trash2 />} variant="outline" onClick={() => void remove()} />
        </>
    );
}

function FolderContents({ folder, playlists }: { folder: UserFolder; playlists: UserPlaylist[] }) {
    if (!playlists.length)
        return (
            <EmptyState
                icon={<FolderOpen />}
                title="This folder is empty"
                description={
                    folder.playlists.length
                        ? 'Some playlists may have been deleted.'
                        : 'Add playlists here, or drag one onto the folder in your Library.'
                }
                action={<AddPlaylistsMenu folder={folder} />}
                compact
            />
        );
    return (
        <MediaGrid>
            {playlists.map((playlist) => (
                <UserPlaylistCard key={playlist.id} playlist={playlist} />
            ))}
        </MediaGrid>
    );
}

export default function FolderPage() {
    const { id = '' } = useParams<{ id: string }>();
    const loaded = useLibrary((state) => state.loaded);
    const folder = useLibrary((state) => state.folders.find((entry) => entry.id === id));
    const allPlaylists = useLibrary((state) => state.playlists);

    if (!loaded) return <PageSkeleton body="cards" />;
    if (!folder)
        return (
            <NotFound
                what="Folder"
                description="It may have been deleted."
                action={<ButtonLink href="/library">Go to Library</ButtonLink>}
            />
        );

    const playlists = folder.playlists.flatMap((playlistId) => allPlaylists.filter((entry) => entry.id === playlistId));

    return (
        <>
            <PageHeader
                title={folder.name}
                type="Folder"
                coverSlot={<FolderArt cover={folder.cover} size="hero" />}
                meta={[
                    playlistCount(playlists.length),
                    folder.createdAt > 0 && `Created ${createdOn(folder.createdAt)}`,
                ]}
                actions={<FolderActions folder={folder} />}
            />
            <FolderContents folder={folder} playlists={playlists} />
        </>
    );
}
