import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Album, Artist, Mix, Playlist, Track, UserPlaylist } from '@/engine/types';
import { yearOf } from '@/lib/format';
import { getTrackArtists } from '@/lib/track';
import { useSetting } from '@/stores/settings';
import { ContextMenu, MediaCard, MoreMenu, useContextMenu, type MediaCardProps } from '@/ui';
import { ArtistLinks } from './ArtistLinks';
import { AlbumMenu, ArtistMenu, MixMenu, PlaylistMenu, UserPlaylistMenu } from './CollectionMenus';
import { loadAlbumTracks, loadUserPlaylistTracks } from './loaders';
import { albumPath, artistPath, coverSrc, trackLinkPath, trackTitle, userPlaylistPath } from './paths';
import { SharedMark } from './SharedMark';
import { TrackMenu } from './TrackMenu';
import { usePlayCollection } from './usePlayCollection';
import { useCovers } from '@/stores/customCovers';

type MenuCardProps = Omit<MediaCardProps, 'actions' | 'onContextMenu'> & { menu: ReactNode; menuLabel: string };

function MenuCard({ menu, menuLabel, ...card }: MenuCardProps) {
    const context = useContextMenu();
    const compact = useSetting(card.round ? 'compactArtistCards' : 'compactAlbumCards');
    return (
        <>
            <MediaCard
                {...card}
                compact={compact}
                onContextMenu={context.onContextMenu}
                actions={
                    <MoreMenu label={menuLabel} placement="bottom-end" variant="glass" size="sm" round>
                        {menu}
                    </MoreMenu>
                }
            />
            <ContextMenu state={context} label={menuLabel}>
                {menu}
            </ContextMenu>
        </>
    );
}

export function AlbumCard({ album, subtitle }: { album: Album; subtitle?: ReactNode }) {
    const covers = useCovers();
    const playback = usePlayCollection({ key: `album:${album.id}` }, () => loadAlbumTracks(album));
    const year = yearOf(album.releaseDate);
    const { t } = useTranslation();
    return (
        <MenuCard
            title={album.title}
            subtitle={
                subtitle ?? (
                    <>
                        {year && t('shared.cards.yearPrefix', { year })}
                        <ArtistLinks inline artists={album.artists.length ? album.artists : [album.artist]} />
                    </>
                )
            }
            cover={covers.album(album)}
            href={albumPath(album.id)}
            onPlay={playback.toggle}
            isPlaying={playback.playing}
            menu={<AlbumMenu album={album} />}
            menuLabel={t('shared.cards.moreOptionsFor', { name: album.title })}
        />
    );
}

export function ArtistCard({ artist }: { artist: Artist }) {
    const { t } = useTranslation();
    return (
        <MenuCard
            title={artist.name}
            subtitle={t('common.nouns.artist')}
            cover={coverSrc(artist.picture)}
            href={artistPath(artist.id)}
            round
            menu={<ArtistMenu artist={artist} />}
            menuLabel={t('shared.cards.moreOptionsFor', { name: artist.name })}
        />
    );
}

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
    const { t } = useTranslation();
    return (
        <MenuCard
            title={playlist.title}
            subtitle={playlist.creator ?? t('common.nouns.playlist')}
            cover={coverSrc(playlist.image)}
            menu={<PlaylistMenu playlist={playlist} />}
            menuLabel={t('shared.cards.moreOptionsFor', { name: playlist.title })}
        />
    );
}

export function MixCard({ mix }: { mix: Mix }) {
    const { t } = useTranslation();
    return (
        <MenuCard
            title={mix.title}
            subtitle={mix.subTitle ?? t('shared.cards.mix')}
            cover={coverSrc(mix.cover)}
            menu={<MixMenu mix={mix} />}
            menuLabel={t('shared.cards.moreOptionsFor', { name: mix.title })}
        />
    );
}

export function UserPlaylistCard({ playlist }: { playlist: UserPlaylist }) {
    const covers = useCovers();
    const playback = usePlayCollection({ key: `userplaylist:${playlist.id}` }, () => loadUserPlaylistTracks(playlist));
    const { t } = useTranslation();
    return (
        <MenuCard
            title={playlist.name}
            titleIcon={<SharedMark playlistId={playlist.id} />}
            subtitle={t('common.entities.track', { count: playlist.numberOfTracks })}
            cover={playlist.cover ? covers.cover(playlist.cover) : undefined}
            collage={playlist.cover ? undefined : playlist.images.map((image) => covers.cover(image, 160))}
            href={userPlaylistPath(playlist.id)}
            onPlay={playlist.numberOfTracks ? playback.toggle : undefined}
            isPlaying={playback.playing}
            menu={<UserPlaylistMenu playlist={playlist} />}
            menuLabel={t('shared.cards.moreOptionsFor', { name: playlist.name })}
        />
    );
}

export function TrackCard({ track, onPlay, playing }: { track: Track; onPlay: () => void; playing: boolean }) {
    const covers = useCovers();
    const year = yearOf(track.album?.releaseDate);
    const title = trackTitle(track);
    const { t } = useTranslation();
    const artists = getTrackArtists(track);
    return (
        <MenuCard
            title={title}
            subtitle={year ? t('shared.cards.artistsYear', { artists, year }) : artists}
            cover={covers.track(track)}
            href={trackLinkPath(track) ?? undefined}
            onPlay={onPlay}
            isPlaying={playing}
            menu={<TrackMenu track={track} />}
            menuLabel={t('shared.cards.moreOptionsFor', { name: title })}
        />
    );
}
