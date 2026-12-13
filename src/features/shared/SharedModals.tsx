import { TrackInfoModal } from '@/features/track/TrackInfoModal';
import { AddToPlaylistModal } from './AddToPlaylistModal';
import { FolderFormModal } from './FolderFormModal';
import { MissingTracksModal } from './playlistImport/MissingTracksModal';
import { PlaylistFormModal } from './PlaylistFormModal';
import { SelectionBar } from './SelectionBar';

export function SharedModals() {
    return (
        <>
            <AddToPlaylistModal />
            <PlaylistFormModal />
            <FolderFormModal />
            <SelectionBar />
            <MissingTracksModal />
            <TrackInfoModal />
        </>
    );
}
