import {
    Ban,
    Disc3,
    Download,
    Heart,
    HeartOff,
    Info,
    ListEnd,
    ListPlus,
    ListStart,
    MicVocal,
    Podcast,
    Radio,
    Share2,
    SquareArrowOutUpRight,
    UserRound,
} from 'lucide-react';
import { useLocation } from 'wouter';
import type { EntityKind } from '@/engine/api/entity-id';
import { isTrackBlocked } from '@/engine/storage/content-blocking';
import type { Track } from '@/engine/types';
import { TrackOfflineItem } from '@/features/offline/OfflineMenuItems';
import { openTrackInfo } from '@/features/track/trackInfo';
import { useIsFavorite } from '@/stores/library';
import { useParty } from '@/stores/party';
import { MenuItem, MenuLabel, MenuSeparator, toast } from '@/ui';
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
import { openAddToPlaylist } from './modals';
import { trackAlbumPath, trackArtistPath, trackArtists, trackLinkPath } from './paths';

type RemoveTracks = (tracks: readonly Track[]) => void;

interface TrackMenuProps {
    track: Track;
    selection?: readonly Track[];
    onRemove?: RemoveTracks;
}

function QueueItems({ tracks }: { tracks: readonly Track[] }) {
    return (
        <>
            <MenuItem icon={<ListStart />} onSelect={() => playNext(tracks)}>
                Play next
            </MenuItem>
            <MenuItem icon={<ListEnd />} onSelect={() => void addToQueue(tracks)}>
                Add to queue
            </MenuItem>
            <MenuItem icon={<ListPlus />} onSelect={() => openAddToPlaylist(tracks)}>
                Add to playlist
            </MenuItem>
        </>
    );
}

function BulkTrackMenu({ tracks, onRemove }: { tracks: readonly Track[]; onRemove?: RemoveTracks }) {
    return (
        <>
            <MenuLabel>{tracks.length} selected</MenuLabel>
            <QueueItems tracks={tracks} />
            <MenuItem icon={<Heart />} onSelect={() => void likeTracks(tracks)}>
                Like all
            </MenuItem>
            <MenuItem icon={<Download />} onSelect={() => void downloadTracks(tracks)}>
                Download
            </MenuItem>
            {onRemove && <RemoveFromPlaylistItem onSelect={() => onRemove(tracks)} />}
        </>
    );
}

function PlaybackItems({ track }: { track: Track }) {
    const liked = useIsFavorite('track', track.id);
    const inParty = useParty((state) => state.status === 'active');
    const requestSong = useParty((state) => state.requestSong);

    return (
        <>
            {track.source.type === 'catalog' && (
                <MenuItem icon={<Radio />} onSelect={() => void startRadio(track)}>
                    Start Infinite Radio
                </MenuItem>
            )}
            <QueueItems tracks={[track]} />
            <MenuItem icon={liked ? <HeartOff /> : <Heart />} onSelect={() => void toggleLike('track', track)}>
                {liked ? 'Remove from Liked' : 'Add to Liked'}
            </MenuItem>
            {inParty && (
                <MenuItem
                    icon={<MicVocal />}
                    onSelect={() => void requestSong(track).then(() => toast.success(`Requested "${track.title}"`))}
                >
                    Request in party
                </MenuItem>
            )}
        </>
    );
}

const albumLabel = (track: Track) => {
    if (track.source.type === 'podcast') return 'Go to podcast';
    return track.source.type === 'tracker' ? 'Go to project' : 'Go to album';
};

function NavigationItems({ track }: { track: Track }) {
    const [, navigate] = useLocation();
    const openCatalog = useCatalogNavigate();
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
            {artistLinks.length > 1 && <MenuLabel>Artists</MenuLabel>}
            {artistLinks.map(({ artist, href }) => (
                <MenuItem
                    key={`${artist.id}-${artist.name}`}
                    icon={<UserRound />}
                    onSelect={() => go('artist', artist.id, href)}
                >
                    {artistLinks.length > 1 ? artist.name : 'Go to artist'}
                </MenuItem>
            ))}
            {albumHref && (
                <MenuItem
                    icon={podcast ? <Podcast /> : <Disc3 />}
                    onSelect={() => go('album', track.album?.id, albumHref)}
                >
                    {albumLabel(track)}
                </MenuItem>
            )}
        </>
    );
}

function ShareItems({ track }: { track: Track }) {
    const path = trackLinkPath(track);
    const originalUrl = track.source.type === 'tracker' ? track.source.tracker.sourceUrl : '';

    return (
        <>
            <MenuItem icon={<Download />} onSelect={() => void downloadTracks([track])}>
                Download
            </MenuItem>
            <TrackOfflineItem track={track} />
            {path && (
                <>
                    <CopyLinkItem path={path} />
                    <MenuItem icon={<Share2 />} onSelect={() => void shareLink(track.title, path)}>
                        Share
                    </MenuItem>
                    <OpenInNewTabItem path={path} />
                </>
            )}
            <MenuItem icon={<Info />} onSelect={() => openTrackInfo(track)}>
                Track info
            </MenuItem>
            {originalUrl && (
                <MenuItem
                    icon={<SquareArrowOutUpRight />}
                    onSelect={() => void window.open(originalUrl, '_blank', 'noopener')}
                >
                    Open original URL
                </MenuItem>
            )}
        </>
    );
}

function BlockItems({ track }: { track: Track }) {
    const catalog = track.source.type === 'catalog';
    const album = track.album;

    return (
        <>
            <MenuItem icon={<Ban />} onSelect={() => toggleTrackBlock(track)}>
                {isTrackBlocked(track.id) ? 'Unblock track' : 'Block track'}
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
            {onRemove && <RemoveFromPlaylistItem onSelect={() => onRemove([track])} />}
            <MenuSeparator />
            <BlockItems track={track} />
        </>
    );
}
