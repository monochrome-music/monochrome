import { Download, Heart, ListEnd, ListPlus, Play, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/ui';
import { addToQueue, downloadTracks, likeTracks } from './actions';
import { openAddToPlaylist } from './modals';
import { playTracksFrom } from './playSource';
import { clearSelection, selectedTracksOf, useSelection } from './selection';
import styles from './SelectionBar.module.css';
import { useTrackClipboard } from './useTrackClipboard';

export function SelectionBar() {
    useTrackClipboard();
    const tracks = useSelection(useShallow((state) => selectedTracksOf(state.tracks, state.selected)));
    if (!tracks.length) return null;

    return (
        <div role="toolbar" aria-label="Selected tracks" className={styles.bar}>
            <span className={styles.count} aria-live="polite">
                {tracks.length} selected
            </span>
            <div className={styles.actions}>
                <Button size="sm" pill icon={<Play />} onClick={() => void playTracksFrom(tracks)}>
                    Play
                </Button>
                <Button size="sm" pill icon={<ListEnd />} onClick={() => void addToQueue(tracks)}>
                    Add to queue
                </Button>
                <Button size="sm" pill icon={<ListPlus />} onClick={() => openAddToPlaylist(tracks)}>
                    Add to playlist
                </Button>
                <Button size="sm" pill icon={<Download />} onClick={() => void downloadTracks(tracks)}>
                    Download
                </Button>
                <Button size="sm" pill icon={<Heart />} onClick={() => void likeTracks(tracks)}>
                    Like
                </Button>
            </div>
            <Button size="sm" pill variant="ghost" icon={<X />} onClick={clearSelection}>
                Clear
            </Button>
        </div>
    );
}
