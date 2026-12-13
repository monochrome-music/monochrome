import { Download, ListMusic, MicVocal } from 'lucide-react';
import { useLayout } from '@/app/layoutStore';
import { offlineSupported } from '@/engine/offline/files';
import { canSaveOffline } from '@/engine/offline/model';
import type { Track } from '@/engine/types';
import { useLyricsAvailability } from '@/features/lyrics/lyricsAvailability';
import { TrackOfflineItem } from '@/features/offline/OfflineMenuItems';
import { downloadTracks, LikeButton } from '@/features/shared';
import { usePlayer } from '@/stores/player';
import { IconButton, Menu, MenuItem } from '@/ui';
import { AddToPlaylistButton } from './TrackBadges';

export function PanelToggle({ view }: { view: 'queue' | 'lyrics' }) {
    const open = useLayout((state) => state.sidePanel === view);
    const label = view === 'queue' ? 'Queue' : 'Lyrics';
    const trackId = usePlayer((state) => state.track?.id);
    const noLyrics = useLyricsAvailability(
        (state) => view === 'lyrics' && trackId !== undefined && state.known.get(String(trackId)) === false
    );
    const disabled = noLyrics && !open;
    return (
        <IconButton
            label={disabled ? 'No lyrics' : open ? `Hide ${label.toLowerCase()}` : label}
            disabled={disabled}
            icon={view === 'queue' ? <ListMusic /> : <MicVocal />}
            size="sm"
            round
            active={open}
            aria-pressed={open}
            onClick={() => useLayout.getState().toggleSidePanel(view)}
        />
    );
}

function DownloadButton({ track }: { track: Track }) {
    if (!offlineSupported || !canSaveOffline(track)) {
        return (
            <IconButton
                label="Download"
                icon={<Download />}
                size="sm"
                round
                onClick={() => void downloadTracks([track])}
            />
        );
    }
    return (
        <Menu
            label="Download"
            placement="top-end"
            trigger={(props) => <IconButton {...props} label="Download" icon={<Download />} size="sm" round />}
        >
            <MenuItem icon={<Download />} onSelect={() => void downloadTracks([track])}>
                Download file
            </MenuItem>
            <TrackOfflineItem track={track} />
        </Menu>
    );
}

export function TrackActions({ track }: { track: Track }) {
    return (
        <>
            <LikeButton kind="track" item={track} />
            <AddToPlaylistButton track={track} size="sm" />
            <DownloadButton track={track} />
        </>
    );
}
