import { collageImages } from '@/engine/storage/playlists';
import type { UserPlaylist } from '@/engine/types';
import { coverSrc, usePageAccent } from '@/features/shared';
import { formatDuration, totalDuration } from '@/lib/format';
import { Cover, PageHeader } from '@/ui';
import { PlaylistActions, type PlaylistActionsProps } from './PlaylistActions';

const playlistType = (playlist: UserPlaylist, owned: boolean): string => {
    if (!owned) return 'Playlist';
    return playlist.isPublic ? 'Public playlist' : 'Private playlist';
};

export function PlaylistHero(props: PlaylistActionsProps) {
    const { playlist } = props;
    const count = playlist.tracks.length;
    usePageAccent(coverSrc(playlist.cover ?? playlist.tracks[0]?.album?.cover, 80));
    return (
        <PageHeader
            title={playlist.name}
            type={playlistType(playlist, props.owned)}
            coverSlot={<PlaylistCover playlist={playlist} />}
            backdrop={coverSrc(playlist.cover ?? playlist.tracks[0]?.album?.cover, 640)}
            description={playlist.description || undefined}
            meta={[
                `${count} ${count === 1 ? 'track' : 'tracks'}`,
                count > 0 && formatDuration(totalDuration(playlist.tracks)),
            ]}
            actions={<PlaylistActions {...props} />}
        />
    );
}

function PlaylistCover({ playlist }: { playlist: UserPlaylist }) {
    return (
        <Cover
            size="hero"
            eager
            src={coverSrc(playlist.cover, 640)}
            collage={collageImages(playlist.tracks).map((image) => coverSrc(image, 320))}
        />
    );
}
