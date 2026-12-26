import { ListMusic } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'wouter';
import { readJson, writeJson } from '@/engine/storage/local';
import { arrangeTracks } from '@/engine/storage/playlists';
import type { Id, SharedInfo, Track } from '@/engine/types';
import { ConnectedTrackList, LoadError, NoMatches, NotFound } from '@/features/shared';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { Avatar, EmptyState, PageFilter, PageSkeleton, toast, Tooltip } from '@/ui';
import { checkOnOpen } from './linkCheck';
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

function AddedBy({ shared, trackId }: { shared: SharedInfo; trackId: Id }) {
    const { t } = useTranslation();
    const member = shared.members.find((item) => item.id === shared.addedBy[trackId]);
    if (!member) return null;
    const name = member.name ?? t('shared.collaborate.unnamed');
    return (
        <Tooltip
            content={member.you ? t('library.userPlaylist.addedByYou') : t('library.userPlaylist.addedBy', { name })}
        >
            <Avatar src={member.avatar} name={name} size="sm" />
        </Tooltip>
    );
}

function EmptyPlaylist({ owned, smart }: { owned: boolean; smart: boolean }) {
    const { t } = useTranslation();
    return (
        <EmptyState
            icon={<ListMusic />}
            title={t(smart ? 'library.userPlaylist.smart.emptyTitle' : 'library.userPlaylist.empty.title')}
            description={
                owned
                    ? t(
                          smart
                              ? 'library.userPlaylist.smart.emptyDescription'
                              : 'library.userPlaylist.empty.description'
                      )
                    : undefined
            }
            compact
        />
    );
}

export default function UserPlaylistPage() {
    const { t } = useTranslation();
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
    const linkedId = ready?.owned && ready.playlist.link ? ready.playlist.id : null;
    useEffect(() => {
        if (linkedId) void checkOnOpen(linkedId);
    }, [linkedId]);

    if (data.status === 'loading') return <PageSkeleton />;
    if (data.status === 'error')
        return <LoadError error={data.error} what={t('common.nouns.playlist')} onRetry={retry} />;
    if (data.status === 'missing')
        return (
            <NotFound what={t('common.nouns.playlist')} description={t('library.userPlaylist.notFoundDescription')} />
        );

    const { playlist, owned } = data;
    const tracks = sortTracks(playlist.tracks, sort);
    const visible = filterTracksByQuery(tracks, query);
    const manual = owned && !playlist.smart;
    const editable = manual && sort === 'custom' && visible === tracks;
    const shared = owned && playlist.shared && playlist.shared.members.length > 1 ? playlist.shared : null;
    const save = (next: Track[]) => {
        replace({ ...playlist, tracks: next });
        arrangeTracks(playlist.id, playlist.tracks, next).catch((error: unknown) => {
            toast.error(i18n.t('library.userPlaylist.updateFailed'), { description: errorMessage(error) });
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
            {tracks.length > 0 && (
                <PageFilter value={query} onValueChange={setQuery} label={t('library.userPlaylist.searchTracks')} />
            )}
            {tracks.length > 0 && !visible.length && <NoMatches />}
            {tracks.length ? (
                <ConnectedTrackList
                    tracks={visible}
                    queue={tracks}
                    context={{ key: `userplaylist:${playlist.id}` }}
                    showCover
                    showAlbum
                    aside={
                        shared ? (index) => <AddedBy shared={shared} trackId={visible[index]?.id ?? ''} /> : undefined
                    }
                    label={playlist.name}
                    onRemove={manual ? remove : undefined}
                    onReorder={editable ? (from, to) => save(move(playlist.tracks, from, to)) : undefined}
                />
            ) : (
                <EmptyPlaylist owned={owned} smart={!!playlist.smart} />
            )}
            {manual && <RecommendedTracks playlist={playlist} />}
        </>
    );
}
