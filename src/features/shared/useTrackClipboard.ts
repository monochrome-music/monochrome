import { useEffect } from 'react';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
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
    if (!playlist || playlist.smart) return;
    let added: number;
    try {
        const updated = await useLibrary.getState().addTracksToPlaylist(playlistId, copied);
        added = updated.tracks.length - playlist.numberOfTracks;
    } catch (error) {
        toast.error(i18n.t('shared.addToPlaylist.failed', { playlist: playlist.name }), {
            description: errorMessage(error),
        });
        return;
    }
    if (added > 0) toast.success(i18n.t('shared.clipboard.pasted', { count: added, playlist: playlist.name }));
    else toast(i18n.t('shared.addToPlaylist.alreadyIn', { playlist: playlist.name }));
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
                toast(i18n.t('shared.clipboard.copied', { count: copied.length }));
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
