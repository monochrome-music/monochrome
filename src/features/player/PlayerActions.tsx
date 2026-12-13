import { Download, ListMusic, MicVocal } from 'lucide-react';
import { useLayout } from '@/app/layoutStore';
import { offlineSupported } from '@/engine/offline/files';
import { canSaveOffline } from '@/engine/offline/model';
import type { Track } from '@/engine/types';
import { TrackOfflineItem } from '@/features/offline/OfflineMenuItems';
import { downloadTracks, LikeButton } from '@/features/shared';
import { IconButton, Menu, MenuItem } from '@/ui';
import { AddToPlaylistButton } from './TrackBadges';

export function PanelToggle({ view }: { view: 'queue' | 'lyrics' }) {
    const open = useLayout((state) => state.sidePanel === view);
    const label = view === 'queue' ? 'Queue' : 'Lyrics';
    return (
        <IconButton
            label={open ? `Hide ${label.toLowerCase()}` : label}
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
