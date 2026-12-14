import { useTranslation } from 'react-i18next';
import { collageImages } from '@/engine/storage/playlists';
import type { UserPlaylist } from '@/engine/types';
import { coverSrc, usePageAccent } from '@/features/shared';
import type { MessageKey } from '@/i18n/keys';
import { formatDuration, totalDuration } from '@/lib/format';
import { Cover, PageHeader } from '@/ui';
import { PlaylistActions, type PlaylistActionsProps } from './PlaylistActions';

const playlistType = (playlist: UserPlaylist, owned: boolean): MessageKey => {
    if (!owned) return 'common.nouns.playlist';
    return playlist.isPublic ? 'library.userPlaylist.type.public' : 'library.userPlaylist.type.private';
};

export function PlaylistHero(props: PlaylistActionsProps) {
    const { t } = useTranslation();
    const { playlist } = props;
    const count = playlist.tracks.length;
    usePageAccent(coverSrc(playlist.cover ?? playlist.tracks[0]?.album?.cover, 80));
    return (
        <PageHeader
            title={playlist.name}
            type={t(playlistType(playlist, props.owned))}
            coverSlot={<PlaylistCover playlist={playlist} />}
            backdrop={coverSrc(playlist.cover ?? playlist.tracks[0]?.album?.cover, 640)}
            description={playlist.description || undefined}
            meta={[
                t('common.entities.track', { count }),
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
