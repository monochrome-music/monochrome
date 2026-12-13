import { ListMusic } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useParams } from 'wouter';
import { readJson, writeJson } from '@/engine/storage/local';
import type { Id, Track } from '@/engine/types';
import { ConnectedTrackList, LoadError, NoMatches, NotFound } from '@/features/shared';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { EmptyState, PageFilter, PageSkeleton, toast } from '@/ui';
import { PlaylistHero } from './PlaylistHero';
import { RecommendedTracks } from './RecommendedTracks';
import { sortTracks, type PlaylistSort } from './sort';
import { filterTracksByQuery } from './trackFilter';
import { usePlaylistData } from './usePlaylistData';

const sortKey = (id: Id) => `playlist-sort-${id}`;

function useStoredSort(id: Id): [PlaylistSort, (sort: PlaylistSort) => void] {
    const [stored, setStored] = useState<{ id: Id; sort: PlaylistSort } | null>(null);
    const sort = stored?.id === id ? stored.sort : readJson<PlaylistSort>(sortKey(id), 'custom');
    const update = (next: PlaylistSort) => {
        writeJson(sortKey(id), next);
        setStored({ id, sort: next });
    };
    return [sort, update];
}

const move = (tracks: readonly Track[], from: number, to: number): Track[] => {
    const next = [...tracks];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);
    return next;
};

function EmptyPlaylist({ owned }: { owned: boolean }) {
    return (
        <EmptyState
            icon={<ListMusic />}
            title="This playlist is empty"
            description={owned ? 'Add tracks from any track menu, or pick from the suggestions below.' : undefined}
            compact
        />
    );
}

export default function UserPlaylistPage() {
    const { id = '' } = useParams<{ id: string }>();
    const [data, replace, retry] = usePlaylistData(id);
    const [sort, setSort] = useStoredSort(id);
    const [filter, setFilter] = useState({ id, query: '' });
    const query = filter.id === id ? filter.query : '';
    const setQuery = (next: string) => setFilter({ id, query: next });
    const ready = data.status === 'ready' ? data : null;

    const remember = useEffectEvent(() => {
        if (ready) useLibrary.getState().addRecent('playlists', { ...ready.playlist, tracks: [] });
    });
    const readyId = ready?.playlist.id;
    useEffect(() => {
        if (readyId) remember();
    }, [readyId]);

    if (data.status === 'loading') return <PageSkeleton />;
    if (data.status === 'error') return <LoadError error={data.error} what="Playlist" onRetry={retry} />;
    if (data.status === 'missing')
        return <NotFound what="Playlist" description="If this is a custom playlist, make sure it is set to public." />;

    const { playlist, owned } = data;
    const tracks = sortTracks(playlist.tracks, sort);
    const visible = filterTracksByQuery(tracks, query);
    const editable = owned && sort === 'custom' && visible === tracks;
    const save = (next: Track[]) => {
        replace({ ...playlist, tracks: next });
        useLibrary
            .getState()
            .updatePlaylist(playlist.id, { tracks: next })
            .catch((error: unknown) => {
                toast.error('Could not update playlist', { description: errorMessage(error) });
                retry();
            });
    };
    const remove = (removed: readonly Track[]) => {
        const ids = new Set(removed.map((track) => track.id));
        save(playlist.tracks.filter((track) => !ids.has(track.id)));
    };

    return (
        <>
            <PlaylistHero playlist={playlist} tracks={tracks} owned={owned} sort={sort} onSortChange={setSort} />
            {tracks.length > 0 && <PageFilter value={query} onValueChange={setQuery} label="Search tracks" />}
            {tracks.length > 0 && !visible.length && <NoMatches />}
            {tracks.length ? (
                <ConnectedTrackList
                    tracks={visible}
                    queue={tracks}
                    context={{ key: `userplaylist:${playlist.id}` }}
                    showCover
                    showAlbum
                    label={playlist.name}
                    onRemove={owned ? remove : undefined}
                    onReorder={editable ? (from, to) => save(move(playlist.tracks, from, to)) : undefined}
                />
            ) : (
                <EmptyPlaylist owned={owned} />
            )}
            {owned && <RecommendedTracks playlist={playlist} />}
        </>
    );
}
