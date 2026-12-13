import { Download, ListEnd, ListPlus, ListStart, Play, Radio, Shuffle } from 'lucide-react';
import type { BulkPlan } from '@/engine/downloads';
import type { Track } from '@/engine/types';
import { toggleOffline } from '@/features/offline/actions';
import { CollectionOfflineItem } from '@/features/offline/OfflineMenuItems';
import { isAbortError } from '@/lib/async';
import { errorMessage } from '@/lib/error';
import { useDownloads } from '@/stores/downloads';
import { usePlayer } from '@/stores/player';
import { MenuItem, MenuSeparator, toast } from '@/ui';
import { addToQueue, playNext } from './actions';
import { CopyLinkItem, OpenInNewTabItem } from './CommonMenuItems';
import { openAddToPlaylist } from './modals';
import type { PlaySource } from './playSource';
import { playCollection, type TrackLoader } from './usePlayCollection';

interface CollectionMenuItemsProps {
    source: PlaySource;
    load: TrackLoader;
    path?: string;
    plan?: (tracks: readonly Track[]) => BulkPlan;
    cover?: string | null;
    radio?: boolean;
    offline?: string;
}

const withTracks = (load: TrackLoader, run: (tracks: readonly Track[]) => unknown) => async () => {
    try {
        const tracks = await load();
        if (tracks.length) await run(tracks);
        else toast.warning('No tracks found');
    } catch (error) {
        if (!isAbortError(error)) toast.error('Could not load tracks', { description: errorMessage(error) });
    }
};

export function CollectionMenuItems({
    source,
    load,
    path,
    plan,
    cover,
    radio = false,
    offline,
}: CollectionMenuItemsProps) {
    const startRadio = withTracks(load, async (tracks) => {
        await playCollection(() => tracks, source);
        await usePlayer.getState().enableRadio(tracks.slice(0, 5));
        toast('Infinite radio started');
    });

    return (
        <>
            <MenuItem icon={<Play />} onSelect={() => void playCollection(load, source)}>
                Play
            </MenuItem>
            <MenuItem icon={<Shuffle />} onSelect={() => void playCollection(load, source, true)}>
                Shuffle play
            </MenuItem>
            {radio && (
                <MenuItem icon={<Radio />} onSelect={() => void startRadio()}>
                    Start radio
                </MenuItem>
            )}
            <MenuItem icon={<ListStart />} onSelect={() => void withTracks(load, playNext)()}>
                Play next
            </MenuItem>
            <MenuItem icon={<ListEnd />} onSelect={() => void withTracks(load, addToQueue)()}>
                Add to queue
            </MenuItem>
            <MenuItem icon={<ListPlus />} onSelect={() => void withTracks(load, openAddToPlaylist)()}>
                Add to playlist
            </MenuItem>
            {plan && (
                <MenuItem
                    icon={<Download />}
                    onSelect={() =>
                        void withTracks(load, (tracks) =>
                            useDownloads.getState().downloadCollection(plan(tracks), { cover })
                        )()
                    }
                >
                    Download
                </MenuItem>
            )}
            {offline !== undefined && (
                <CollectionOfflineItem
                    collection={source.key}
                    onSelect={() => void withTracks(load, (tracks) => toggleOffline(tracks, offline, source.key))()}
                />
            )}
            {path && (
                <>
                    <MenuSeparator />
                    <CopyLinkItem path={path} />
                    <OpenInNewTabItem path={path} />
                </>
            )}
        </>
    );
}
