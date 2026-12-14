import { FolderOpen, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'wouter';
import type { UserFolder, UserPlaylist } from '@/engine/types';
import { FolderArt } from '@/features/library/FolderArt';
import { confirmDeleteFolder, playlistCount } from '@/features/library/folderActions';
import { formatDate } from '@/i18n/format';
import { NotFound, openFolderForm, UserPlaylistCard } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { ButtonLink, EmptyState, IconButton, MediaGrid, PageHeader, PageSkeleton } from '@/ui';
import { AddPlaylistsMenu } from './AddPlaylistsMenu';

const createdOn = (timestamp: number) => formatDate(timestamp, { year: 'numeric', month: 'long', day: 'numeric' });

function FolderActions({ folder }: { folder: UserFolder }) {
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    const remove = async () => {
        if (await confirmDeleteFolder(folder)) navigate('/library');
    };
    return (
        <>
            <AddPlaylistsMenu folder={folder} />
            <IconButton
                label={t('library.folder.rename')}
                icon={<Pencil />}
                variant="outline"
                onClick={() => openFolderForm(folder)}
            />
            <IconButton
                label={t('library.folder.delete')}
                icon={<Trash2 />}
                variant="outline"
                onClick={() => void remove()}
            />
        </>
    );
}

function FolderContents({ folder, playlists }: { folder: UserFolder; playlists: UserPlaylist[] }) {
    const { t } = useTranslation();
    if (!playlists.length)
        return (
            <EmptyState
                icon={<FolderOpen />}
                title={t('library.folder.empty.title')}
                description={
                    folder.playlists.length
                        ? t('library.folder.empty.missing')
                        : t('library.folder.empty.description')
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
    const { t } = useTranslation();
    const { id = '' } = useParams<{ id: string }>();
    const loaded = useLibrary((state) => state.loaded);
    const folder = useLibrary((state) => state.folders.find((entry) => entry.id === id));
    const allPlaylists = useLibrary((state) => state.playlists);

    if (!loaded) return <PageSkeleton body="cards" />;
    if (!folder)
        return (
            <NotFound
                what={t('library.folder.type')}
                description={t('library.folder.notFoundDescription')}
                action={<ButtonLink href="/library">{t('library.folder.goToLibrary')}</ButtonLink>}
            />
        );

    const playlists = folder.playlists.flatMap((playlistId) => allPlaylists.filter((entry) => entry.id === playlistId));

    return (
        <>
            <PageHeader
                title={folder.name}
                type={t('library.folder.type')}
                coverSlot={<FolderArt cover={folder.cover} size="hero" />}
                meta={[
                    playlistCount(playlists.length),
                    folder.createdAt > 0 && t('library.folder.created', { date: createdOn(folder.createdAt) }),
                ]}
                actions={<FolderActions folder={folder} />}
            />
            <FolderContents folder={folder} playlists={playlists} />
        </>
    );
}
