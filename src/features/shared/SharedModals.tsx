import { TrackInfoModal } from '@/features/track/TrackInfoModal';
import { AddToPlaylistModal } from './AddToPlaylistModal';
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
            <FolderFormModal />
            <SelectionBar />
            <MissingTracksModal />
            <TrackInfoModal />
        </>
    );
}
