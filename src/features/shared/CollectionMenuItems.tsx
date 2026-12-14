import { Download, ListEnd, ListPlus, ListStart, Play, Radio, Shuffle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BulkPlan } from '@/engine/downloads';
import type { Track } from '@/engine/types';
import { toggleOffline } from '@/features/offline/actions';
import { i18n } from '@/i18n';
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
        else toast.warning(i18n.t('shared.menu.noTracks'));
    } catch (error) {
        if (!isAbortError(error)) toast.error(i18n.t('shared.menu.loadFailed'), { description: errorMessage(error) });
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
    const { t } = useTranslation();
    const startRadio = withTracks(load, async (tracks) => {
        await playCollection(() => tracks, source);
        await usePlayer.getState().enableRadio(tracks.slice(0, 5));
        toast(i18n.t('shared.actions.radioStarted'));
    });

    return (
        <>
            <MenuItem icon={<Play />} onSelect={() => void playCollection(load, source)}>
                {t('common.actions.play')}
            </MenuItem>
            <MenuItem icon={<Shuffle />} onSelect={() => void playCollection(load, source, true)}>
                {t('shared.menu.shufflePlay')}
            </MenuItem>
            {radio && (
                <MenuItem icon={<Radio />} onSelect={() => void startRadio()}>
                    {t('shared.menu.startRadio')}
                </MenuItem>
            )}
            <MenuItem icon={<ListStart />} onSelect={() => void withTracks(load, playNext)()}>
                {t('common.actions.playNext')}
            </MenuItem>
            <MenuItem icon={<ListEnd />} onSelect={() => void withTracks(load, addToQueue)()}>
                {t('common.actions.addToQueue')}
            </MenuItem>
            <MenuItem icon={<ListPlus />} onSelect={() => void withTracks(load, openAddToPlaylist)()}>
                {t('common.actions.addToPlaylist')}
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
                    {t('common.actions.download')}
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
