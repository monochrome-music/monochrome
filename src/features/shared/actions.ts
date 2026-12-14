import { createElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { getAlbum } from '@/engine/api/catalog';
import { queuePlan } from '@/engine/downloads';
import { SCROBBLERS } from '@/engine/scrobble/services';
import { loveOnLike } from '@/engine/scrobble/session';
import { setFavorite } from '@/engine/storage/favorites';
import type { FavoriteItems, FavoriteKind, Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { copyText, shareUrl } from '@/lib/url';
import { useDownloads } from '@/stores/downloads';
import { useLibrary } from '@/stores/library';
import { usePlayer } from '@/stores/player';
import { useQueue } from '@/stores/queue';
import { useScrobble } from '@/stores/scrobble';
import { getSettingValue } from '@/stores/settings';
import { toast } from '@/ui';
import { playTracksFrom } from './playSource';

const playingNext = (tracks: readonly Track[]) =>
    tracks.length === 1
        ? i18n.t('shared.actions.playNextOne', { title: tracks[0]?.title ?? '' })
        : i18n.t('shared.actions.playNextMany', { count: tracks.length });

const addedToQueue = (tracks: readonly Track[]) =>
    tracks.length === 1
        ? i18n.t('shared.actions.addedToQueueOne', { title: tracks[0]?.title ?? '' })
        : i18n.t('shared.actions.addedToQueueMany', { count: tracks.length });

const likedMessage = (tracks: readonly Track[]) =>
    tracks.length === 1
        ? i18n.t('shared.actions.likedOne', { title: tracks[0]?.title ?? '' })
        : i18n.t('shared.actions.likedMany', { count: tracks.length });

export const playNext = (tracks: readonly Track[]): void => {
    if (!tracks.length) return;
    useQueue.getState().addNext(tracks);
    toast(playingNext(tracks));
};

export const addToQueue = async (tracks: readonly Track[]): Promise<void> => {
    if (!tracks.length) return;
    await useQueue.getState().addToQueue(tracks);
    toast(addedToQueue(tracks));
};

export const startRadio = async (track: Track): Promise<void> => {
    await playTracksFrom([track]);
    await usePlayer.getState().enableRadio([track]);
    toast(i18n.t('shared.actions.radioStarted'), {
        description: i18n.t('shared.actions.radioBasedOn', { title: track.title }),
    });
};

export const downloadTracks = async (tracks: readonly Track[]): Promise<void> => {
    const { downloadTrack, downloadCollection } = useDownloads.getState();
    const [first] = tracks;
    if (!first) return;
    await (tracks.length === 1 ? downloadTrack(first) : downloadCollection(queuePlan(tracks)));
};

export const copyLink = async (path: string): Promise<void> => {
    const url = shareUrl(path);
    if (await copyText(url)) toast.success(i18n.t('shared.actions.linkCopied'));
    else toast(url);
};

export const shareLink = async (title: string, path: string): Promise<void> => {
    const url = shareUrl(path);
    if (!navigator.share) return copyLink(path);
    try {
        await navigator.share({ title, url });
    } catch (error) {
        if (error instanceof Error && error.name !== 'AbortError') await copyLink(path);
    }
};

export const openInNewTab = (path: string): void => {
    window.open(shareUrl(path), '_blank', 'noopener');
};

const reportScrobble = useScrobble.getState().reportError;

const likeAlbumTracks = async (albumId: string): Promise<void> => {
    const { tracks } = await getAlbum(albumId);
    const liked = useLibrary.getState().favoriteIds.track;
    const fresh = tracks.filter((track) => !track.unavailable && !liked.has(track.id));
    await Promise.all(fresh.map((track) => setFavorite('track', track, true)));
    if (fresh.length) toast.success(likedMessage(fresh));
};

export const toggleLike = async <K extends FavoriteKind>(kind: K, item: FavoriteItems[K]): Promise<boolean> => {
    const liked = await useLibrary.getState().toggleFavorite(kind, item);
    if (liked && kind === 'track') loveOnLike(item as Track, SCROBBLERS, reportScrobble);
    if (liked && kind === 'album' && getSettingValue('likeAlbumTracks')) {
        void likeAlbumTracks(String(item.id)).catch(() => toast.error(i18n.t('shared.actions.likeAlbumFailed')));
    }
    return liked;
};

export const likeTracks = async (tracks: readonly Track[]): Promise<void> => {
    const liked = useLibrary.getState().favoriteIds.track;
    const fresh = tracks.filter((track) => !liked.has(track.id));
    await Promise.all(fresh.map((track) => setFavorite('track', track, true)));
    fresh.forEach((track) => loveOnLike(track, SCROBBLERS, reportScrobble));
    toast.success(fresh.length ? likedMessage(fresh) : i18n.t('shared.actions.alreadyLiked'));
};

function SignInToShare() {
    const { t } = useTranslation();
    return t('shared.actions.signInToShare');
}

export const SIGN_IN_TO_SHARE: ReactNode = createElement(SignInToShare);
