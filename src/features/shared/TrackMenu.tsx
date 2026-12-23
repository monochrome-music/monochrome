import {
    Ban,
    Disc3,
    Ellipsis,
    Download,
    Heart,
    HeartOff,
    Info,
    ListEnd,
    ListPlus,
    ListStart,
    MicVocal,
    Plus,
    Podcast,
    Radio,
    Share2,
    SquareArrowOutUpRight,
    UserRound,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import type { EntityKind } from '@/engine/api/entity-id';
import { trackCoverTarget } from '@/engine/covers';
import { isTrackBlocked } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import { TrackOfflineItem } from '@/features/offline/OfflineMenuItems';
import { openTrackInfo } from '@/features/track/trackInfo';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { useIsFavorite, useLibrary } from '@/stores/library';
import { useParty } from '@/stores/party';
import { MenuItem, MenuLabel, MenuSeparator, MenuSubmenu, toast } from '@/ui';
import { addToQueue, downloadTracks, likeTracks, playNext, shareLink, startRadio, toggleLike } from './actions';
import { toggleTrackBlock } from './blocking';
import { needsCatalogLookup, useCatalogNavigate } from './catalogLinks';
import {
    BlockAlbumItem,
    BlockArtistItem,
    CopyLinkItem,
    OpenInNewTabItem,
    RemoveFromPlaylistItem,
} from './CommonMenuItems';
import { addTracksTo } from './addToPlaylist';
import { CustomCoverItems } from './CustomCoverItems';
import { openAddToPlaylist, openCreatePlaylist } from './modals';
import { SourceMenu } from './SourceMenu';
import { trackAlbumPath, trackArtistPath, trackArtists, trackLinkPath } from './paths';

type RemoveTracks = (tracks: readonly Track[]) => void;

interface TrackMenuProps {
    track: Track;
    selection?: readonly Track[];
    onRemove?: RemoveTracks;
}

const QUICK_PLAYLISTS = 8;

function PlaylistSubmenu({ tracks }: { tracks: readonly Track[] }) {
    const { t } = useTranslation();
    const playlists = useLibrary((state) => state.playlists).filter((playlist) => !playlist.smart);
    if (!playlists.length) {
        return (
            <MenuItem icon={<ListPlus />} onSelect={() => openAddToPlaylist(tracks)}>
                {t('common.actions.addToPlaylist')}
            </MenuItem>
        );
    }
    return (
        <MenuSubmenu icon={<ListPlus />} label={t('common.actions.addToPlaylist')}>
            <MenuItem icon={<Plus />} onSelect={() => openCreatePlaylist(tracks)}>
                {t('shared.addToPlaylist.newPlaylist')}
            </MenuItem>
            <MenuSeparator />
            {playlists.slice(0, QUICK_PLAYLISTS).map((playlist) => (
                <MenuItem key={playlist.id} onSelect={() => void addTracksTo(playlist, tracks)}>
                    {playlist.name}
                </MenuItem>
            ))}
            {playlists.length > QUICK_PLAYLISTS && (
                <MenuItem icon={<Ellipsis />} onSelect={() => openAddToPlaylist(tracks)}>
                    {t('shared.addToPlaylist.more')}
                </MenuItem>
            )}
        </MenuSubmenu>
    );
}

function QueueItems({ tracks }: { tracks: readonly Track[] }) {
    const { t } = useTranslation();
    return (
        <>
            <MenuItem icon={<ListStart />} onSelect={() => playNext(tracks)}>
                {t('common.actions.playNext')}
            </MenuItem>
            <MenuItem icon={<ListEnd />} onSelect={() => void addToQueue(tracks)}>
                {t('common.actions.addToQueue')}
            </MenuItem>
            <PlaylistSubmenu tracks={tracks} />
        </>
    );
}

function BulkTrackMenu({ tracks, onRemove }: { tracks: readonly Track[]; onRemove?: RemoveTracks }) {
    const { t } = useTranslation();
    return (
        <>
            <MenuLabel>{t('shared.selection.count', { count: tracks.length })}</MenuLabel>
            <QueueItems tracks={tracks} />
            <MenuItem icon={<Heart />} onSelect={() => void likeTracks(tracks)}>
                {t('shared.menu.likeAll')}
            </MenuItem>
            <MenuItem icon={<Download />} onSelect={() => void downloadTracks(tracks)}>
                {t('common.actions.download')}
            </MenuItem>
            {onRemove && <RemoveFromPlaylistItem onSelect={() => onRemove(tracks)} />}
        </>
    );
}

function PlaybackItems({ track }: { track: Track }) {
    const liked = useIsFavorite('track', track.id);
    const inParty = useParty((state) => state.status === 'active');
    const requestSong = useParty((state) => state.requestSong);
    const { t } = useTranslation();

    return (
        <>
            {track.source.type === 'catalog' && (
                <MenuItem icon={<Radio />} onSelect={() => void startRadio(track)}>
                    {t('shared.menu.startInfiniteRadio')}
                </MenuItem>
            )}
            <QueueItems tracks={[track]} />
            <MenuItem icon={liked ? <HeartOff /> : <Heart />} onSelect={() => void toggleLike('track', track)}>
                {liked ? t('shared.like.remove') : t('shared.like.add')}
            </MenuItem>
            {inParty && (
                <MenuItem
                    icon={<MicVocal />}
                    onSelect={() =>
                        void requestSong(track).then(() =>
                            toast.success(i18n.t('shared.menu.requested', { title: track.title }))
                        )
                    }
                >
                    {t('shared.menu.requestInParty')}
                </MenuItem>
            )}
        </>
    );
}

const albumLabel = (track: Track): MessageKey => {
    if (track.source.type === 'podcast') return 'shared.menu.goToPodcast';
    return track.source.type === 'tracker' ? 'shared.menu.goToProject' : 'common.actions.goToAlbum';
};

function NavigationItems({ track }: { track: Track }) {
    const [, navigate] = useLocation();
    const openCatalog = useCatalogNavigate();
    const { t } = useTranslation();
    const podcast = track.source.type === 'podcast';
    const albumHref = trackAlbumPath(track);
    const artistLinks = podcast
        ? []
        : trackArtists(track).flatMap((artist) => {
              const href = trackArtistPath(track, artist);
              return href ? [{ artist, href }] : [];
          });
    const go = (kind: EntityKind, id: string | undefined, href: string) =>
        id && needsCatalogLookup(track, id) ? openCatalog(track, kind, id) : navigate(href);

    return (
        <>
            {artistLinks.length > 1 && <MenuLabel>{t('common.nouns.artists')}</MenuLabel>}
            {artistLinks.map(({ artist, href }) => (
                <MenuItem
                    key={`${artist.id}-${artist.name}`}
                    icon={<UserRound />}
                    onSelect={() => go('artist', artist.id, href)}
                >
                    {artistLinks.length > 1 ? artist.name : t('common.actions.goToArtist')}
                </MenuItem>
            ))}
            {albumHref && (
                <MenuItem
                    icon={podcast ? <Podcast /> : <Disc3 />}
                    onSelect={() => go('album', track.album?.id, albumHref)}
                >
                    {t(albumLabel(track))}
                </MenuItem>
            )}
        </>
    );
}

function ShareItems({ track }: { track: Track }) {
    const path = trackLinkPath(track);
    const originalUrl = track.source.type === 'tracker' ? track.source.tracker.sourceUrl : '';
    const { t } = useTranslation();

    return (
        <>
            <MenuItem icon={<Download />} onSelect={() => void downloadTracks([track])}>
                {t('common.actions.download')}
            </MenuItem>
            <TrackOfflineItem track={track} />
            {track.source.type === 'catalog' && <SourceMenu track={track} />}
            {path && (
                <>
                    <CopyLinkItem path={path} />
                    <MenuItem icon={<Share2 />} onSelect={() => void shareLink(track.title, path)}>
                        {t('common.actions.share')}
                    </MenuItem>
                    <OpenInNewTabItem path={path} />
                </>
            )}
            <MenuItem icon={<Info />} onSelect={() => openTrackInfo(track)}>
                {t('shared.menu.trackInfo')}
            </MenuItem>
            {originalUrl && (
                <MenuItem
                    icon={<SquareArrowOutUpRight />}
                    onSelect={() => void window.open(originalUrl, '_blank', 'noopener')}
                >
                    {t('shared.menu.openOriginalUrl')}
                </MenuItem>
            )}
        </>
    );
}

function BlockItems({ track }: { track: Track }) {
    const catalog = track.source.type === 'catalog';
    const album = track.album;
    const { t } = useTranslation();

    return (
        <>
            <MenuItem icon={<Ban />} onSelect={() => toggleTrackBlock(track)}>
                {isTrackBlocked(track.id) ? t('shared.menu.unblockTrack') : t('shared.menu.blockTrack')}
            </MenuItem>
            {catalog && album?.id && <BlockAlbumItem album={{ ...album, artist: track.artist }} />}
            {catalog && track.artist.id && <BlockArtistItem artist={track.artist} />}
        </>
    );
}

export function TrackMenu({ track, selection, onRemove }: TrackMenuProps) {
    if (selection && selection.length > 1) return <BulkTrackMenu tracks={selection} onRemove={onRemove} />;

    return (
        <>
            <PlaybackItems track={track} />
            <MenuSeparator />
            <NavigationItems track={track} />
            <MenuSeparator />
            <ShareItems track={track} />
            <CustomCoverItems target={trackCoverTarget(track)} />
            {onRemove && <RemoveFromPlaylistItem onSelect={() => onRemove([track])} />}
            <MenuSeparator />
            <BlockItems track={track} />
        </>
    );
}
