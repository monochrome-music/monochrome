import { Disc3, ListMusic, UserRound } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { AlbumCard, ArtistCard, MixCard, NoMatches, PlaylistCard } from '@/features/shared';
import { useLibrary } from '@/stores/library';
import { CardGridSkeleton, EmptyState, MediaGrid } from '@/ui';
import { matchQuery } from './matchQuery';

type Kind = 'albums' | 'artists' | 'playlists';

interface Entry {
    key: string;
    addedAt: number;
    text: (string | null | undefined)[];
    node: ReactNode;
}

const EMPTY: Record<Kind, { icon: ReactNode; title: string }> = {
    albums: { icon: <Disc3 />, title: 'No liked albums yet' },
    artists: { icon: <UserRound />, title: 'No liked artists yet' },
    playlists: { icon: <ListMusic />, title: 'No liked playlists or mixes yet' },
};

function useEntries(kind: Kind): Entry[] {
    const favorites = useLibrary((state) => state.favorites);
    if (kind === 'albums')
        return favorites.album.map((album) => ({
            key: album.id,
            addedAt: album.addedAt,
            text: [album.title, album.artist.name],
            node: <AlbumCard album={album} />,
        }));
    if (kind === 'artists')
        return favorites.artist.map((artist) => ({
            key: artist.id,
            addedAt: artist.addedAt,
            text: [artist.name],
            node: <ArtistCard artist={artist} />,
        }));
    return [
        ...favorites.playlist.map((playlist) => ({
            key: `playlist:${playlist.id}`,
            addedAt: playlist.addedAt,
            text: [playlist.title, playlist.creator],
            node: <PlaylistCard playlist={playlist} />,
        })),
        ...favorites.mix.map((mix) => ({
            key: `mix:${mix.id}`,
            addedAt: mix.addedAt,
            text: [mix.title, mix.subTitle],
            node: <MixCard mix={mix} />,
        })),
    ].sort((a, b) => b.addedAt - a.addedAt);
}

export function FavoritesTab({ kind, loaded, query }: { kind: Kind; loaded: boolean; query: string }) {
    const entries = useEntries(kind);
    const visible = entries.filter((entry) => matchQuery(query, ...entry.text));

    if (!loaded) return <CardGridSkeleton round={kind === 'artists'} />;
    if (!entries.length) return <EmptyState {...EMPTY[kind]} />;
    if (!visible.length) return <NoMatches />;
    return (
        <MediaGrid>
            {visible.map((entry) => (
                <Fragment key={entry.key}>{entry.node}</Fragment>
            ))}
        </MediaGrid>
    );
}
