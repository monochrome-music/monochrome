import { Check, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getPlaylists } from '@/engine/storage/playlists';
import type { Track, UserPlaylist } from '@/engine/types';
import { useLibrary } from '@/stores/library';
import { Cover, EmptyState, Modal, SearchInput, toast } from '@/ui';
import styles from './AddToPlaylistModal.module.css';
import { closeAddToPlaylist, openCreatePlaylist, useModals } from './modals';
import { coverSrc } from './paths';

const containsAll = (playlist: UserPlaylist, tracks: readonly Track[]) => {
    const ids = new Set(playlist.tracks.map((track) => track.id));
    return tracks.every((track) => ids.has(track.id));
};

interface PlaylistOptionProps {
    playlist: UserPlaylist;
    added: boolean;
    onPick: (playlist: UserPlaylist) => void;
}

const PlaylistOption = ({ playlist, added, onPick }: PlaylistOptionProps) => (
    <li>
        <button type="button" className={styles.option} aria-pressed={added} onClick={() => onPick(playlist)}>
            <Cover
                src={coverSrc(playlist.cover, 160)}
                collage={playlist.images.map((image) => coverSrc(image, 160))}
                size="sm"
            />
            <span className={styles.meta}>
                <span className={styles.name}>{playlist.name}</span>
                <span className={styles.count}>
                    {playlist.numberOfTracks} {playlist.numberOfTracks === 1 ? 'track' : 'tracks'}
                </span>
            </span>
            {added && <Check className={styles.added} aria-label="Already added" />}
        </button>
    </li>
);

const useAddedPlaylistIds = (tracks: readonly Track[] | null): ReadonlySet<string> => {
    const [added, setAdded] = useState<ReadonlySet<string>>(new Set());

    useEffect(() => {
        if (!tracks) return;
        let live = true;
        void getPlaylists({ includeTracks: true }).then((all) => {
            if (!live) return;
            setAdded(new Set(all.filter((playlist) => containsAll(playlist, tracks)).map((playlist) => playlist.id)));
        });
        return () => {
            live = false;
            setAdded(new Set());
        };
    }, [tracks]);

    return added;
};

function CreatePlaylistOption({ autoFocus, onCreate }: { autoFocus: boolean; onCreate: () => void }) {
    return (
        <li>
            <button
                type="button"
                className={styles.option}
                data-autofocus={autoFocus ? true : undefined}
                onClick={onCreate}
            >
                <span className={styles.createArt}>
                    <Plus />
                </span>
                <span className={styles.name}>New playlist</span>
            </button>
        </li>
    );
}

export function AddToPlaylistModal() {
    const tracks = useModals((state) => state.addTracks);
    const playlists = useLibrary((state) => state.playlists);
    const [filter, setFilter] = useState('');
    const added = useAddedPlaylistIds(tracks);

    const visible = playlists.filter((playlist) => playlist.name.toLowerCase().includes(filter.trim().toLowerCase()));

    const close = () => {
        setFilter('');
        closeAddToPlaylist();
    };

    const pick = async (playlist: UserPlaylist) => {
        if (!tracks) return;
        close();
        const before = playlist.numberOfTracks;
        const updated = await useLibrary.getState().addTracksToPlaylist(playlist.id, tracks);
        const count = updated.tracks.length - before;
        if (count) toast.success(`Added ${count === 1 ? '1 track' : `${count} tracks`} to ${playlist.name}`);
        else toast(`Already in ${playlist.name}`);
    };

    return (
        <Modal
            open={tracks !== null}
            onClose={close}
            title="Add to playlist"
            description={tracks?.length === 1 ? tracks[0]?.title : `${tracks?.length ?? 0} tracks`}
            size="sm"
        >
            <div className={styles.body}>
                {playlists.length > 5 && (
                    <SearchInput
                        value={filter}
                        onValueChange={setFilter}
                        placeholder="Filter playlists"
                        data-autofocus
                    />
                )}
                <ul className={styles.list}>
                    <CreatePlaylistOption
                        autoFocus={playlists.length <= 5}
                        onCreate={() => {
                            setFilter('');
                            openCreatePlaylist(tracks ?? []);
                        }}
                    />
                    {visible.map((playlist) => (
                        <PlaylistOption
                            key={playlist.id}
                            playlist={playlist}
                            added={added.has(playlist.id)}
                            onPick={pick}
                        />
                    ))}
                </ul>
                {!visible.length && filter && <EmptyState compact title="No matching playlists" />}
            </div>
        </Modal>
    );
}
