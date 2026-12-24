import { useEffect, useState } from 'react';
import { getPublicPlaylist } from '@/engine/accounts/profile';
import { refreshSmartPlaylist } from '@/engine/smartplaylists/refresh';
import { getPlaylist } from '@/engine/storage/playlists';
import type { Id, UserPlaylist } from '@/engine/types';
import { toError } from '@/lib/error';
import { useLibrary } from '@/stores/library';

type PlaylistData =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'error'; error: Error }
    | { status: 'ready'; playlist: UserPlaylist; owned: boolean };

type Loaded = { id: Id; version: string | null; data: PlaylistData };

const load = async (id: Id): Promise<PlaylistData> => {
    const local = await getPlaylist(id);
    if (local) return { status: 'ready', playlist: await refreshSmartPlaylist(local), owned: true };
    const remote = await getPublicPlaylist(id);
    return remote ? { status: 'ready', playlist: remote, owned: false } : { status: 'missing' };
};

export function usePlaylistData(id: Id): [PlaylistData, (playlist: UserPlaylist) => void, () => void] {
    const version = useLibrary((state) => {
        const playlist = state.playlists.find((item) => item.id === id);
        return playlist ? `${playlist.updatedAt}:${playlist.shared?.rev ?? ''}` : null;
    });
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;
        const settle = (data: PlaylistData) => {
            if (!cancelled) setLoaded({ id, version, data });
        };
        load(id).then(settle, (error: unknown) => settle({ status: 'error', error: toError(error) }));
        return () => {
            cancelled = true;
        };
    }, [id, version, attempt]);

    const data: PlaylistData = loaded?.id === id ? loaded.data : { status: 'loading' };
    const replace = (playlist: UserPlaylist) =>
        setLoaded({ id, version, data: { status: 'ready', playlist, owned: true } });
    return [data, replace, () => setAttempt((count) => count + 1)];
}
