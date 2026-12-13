import { useEffect } from 'react';
import { useLibrary } from '@/stores/library';
import { toast } from '@/ui';
import { selectedTracksOf, useSelection } from './selection';

const PLAYLIST_PATH = /^\/userplaylist\/([^/]+)$/;

const isEditable = (element: Element | null) =>
    element instanceof HTMLElement &&
    (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.isContentEditable);

const paste = async (playlistId: string) => {
    const { copied } = useSelection.getState();
    const playlist = useLibrary.getState().playlists.find((item) => item.id === playlistId);
    if (!playlist) return;
    const updated = await useLibrary.getState().addTracksToPlaylist(playlistId, copied);
    const added = updated.tracks.length - playlist.numberOfTracks;
    if (added) toast.success(`Pasted ${added === 1 ? '1 track' : `${added} tracks`} into ${playlist.name}`);
    else toast(`Already in ${playlist.name}`);
};

export function useTrackClipboard(): void {
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey) || isEditable(document.activeElement)) return;
            const key = event.key.toLowerCase();
            const state = useSelection.getState();
            if (key === 'c' && state.selected.size) {
                event.preventDefault();
                const copied = selectedTracksOf(state.tracks, state.selected);
                useSelection.setState({ copied });
                toast(`Copied ${copied.length === 1 ? '1 track' : `${copied.length} tracks`}`);
            } else if (key === 'v' && state.copied.length) {
                const match = PLAYLIST_PATH.exec(window.location.pathname);
                if (!match?.[1]) return;
                event.preventDefault();
                void paste(decodeURIComponent(match[1]));
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, []);
}
