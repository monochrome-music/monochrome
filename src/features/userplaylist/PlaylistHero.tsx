import { useTranslation } from 'react-i18next';
import { LINK_SERVICES } from '@/engine/import';
import { collageImages } from '@/engine/storage/playlists';
import type { UserPlaylist } from '@/engine/types';
import { usePageAccent } from '@/features/shared';
import type { MessageKey } from '@/i18n/keys';
import { formatDuration, totalDuration } from '@/lib/format';
import { Cover, PageHeader } from '@/ui';
import { PlaylistActions, type PlaylistActionsProps } from './PlaylistActions';
import { useCovers } from '@/stores/customCovers';

const playlistType = (playlist: UserPlaylist, owned: boolean): MessageKey => {
    if (!owned) return 'common.nouns.playlist';
    if (playlist.smart) return 'library.userPlaylist.type.smart';
    if (playlist.shared) return 'library.userPlaylist.type.shared';
    return playlist.isPublic ? 'library.userPlaylist.type.public' : 'library.userPlaylist.type.private';
};

export function PlaylistHero(props: PlaylistActionsProps) {
    const covers = useCovers();
    const { t } = useTranslation();
    const { playlist } = props;
    const count = playlist.tracks.length;
    const people = props.owned ? playlist.shared?.members : undefined;
    const owner = people?.find((member) => member.owner && !member.you)?.name;
    usePageAccent(covers.cover(playlist.cover ?? playlist.tracks[0]?.album?.cover, 80));
    return (
        <PageHeader
            title={playlist.name}
            type={t(playlistType(playlist, props.owned))}
            coverSlot={<PlaylistCover playlist={playlist} />}
            backdrop={covers.cover(playlist.cover ?? playlist.tracks[0]?.album?.cover, 640)}
            description={playlist.description || undefined}
            meta={[
                owner && t('library.userPlaylist.by', { name: owner }),
                people && t('library.userPlaylist.people', { count: people.length }),
                props.owned &&
                    playlist.link &&
                    t('library.userPlaylist.link.from', { service: LINK_SERVICES[playlist.link.service] }),
                t('common.entities.track', { count }),
                count > 0 && formatDuration(totalDuration(playlist.tracks)),
            ]}
            actions={<PlaylistActions {...props} />}
        />
    );
}

function PlaylistCover({ playlist }: { playlist: UserPlaylist }) {
    const covers = useCovers();
    return (
        <Cover
            size="hero"
            eager
            src={covers.cover(playlist.cover, 640)}
            collage={collageImages(playlist.tracks).map((image) => covers.cover(image, 320))}
        />
    );
}
