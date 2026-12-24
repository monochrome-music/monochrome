import { TrackInfoModal } from '@/features/track/TrackInfoModal';
import { AddToPlaylistModal } from './AddToPlaylistModal';
import { CollaborateModal } from './CollaborateModal';
import { FolderFormModal } from './FolderFormModal';
import { MissingTracksModal } from './playlistImport/MissingTracksModal';
import { PlaylistFormModal } from './PlaylistFormModal';
import { SelectionBar } from './SelectionBar';
import { SmartPlaylistModal } from './SmartPlaylistModal';

export function SharedModals() {
    return (
        <>
            <AddToPlaylistModal />
            <PlaylistFormModal />
            <SmartPlaylistModal />
            <CollaborateModal />
            <FolderFormModal />
            <SelectionBar />
            <MissingTracksModal />
            <TrackInfoModal />
        </>
    );
}
