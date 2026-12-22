import { create } from 'zustand';
import { onLibraryChange, type LibraryChange } from '@/engine/storage/events';
import { getFavorites, toggleFavorite } from '@/engine/storage/favorites';
import {
    addAlbumToFolder,
    addPlaylistToFolder,
    createFolder,
    deleteFolder,
    getFolders,
    removeAlbumFromFolder,
    removePlaylistFromFolder,
    updateFolder,
} from '@/engine/storage/folders';
import { addToHistory, clearHistory, getHistory } from '@/engine/storage/history';
import { getPinned, togglePinned } from '@/engine/storage/pinned';
import {
    addTracksToPlaylist,
    createPlaylist,
    deletePlaylist,
    getPlaylists,
    removeTrackFromPlaylist,
    updatePlaylist,
} from '@/engine/storage/playlists';
import { addRecent, clearRecents, getRecents } from '@/engine/storage/recent';
import type {
    Favorite,
    FavoriteItems,
    FavoriteKind,
    HistoryEntry,
    Id,
    PinnedItem,
    RecentActivity,
    UserFolder,
    UserPlaylist,
} from '@/engine/types';

const KINDS: readonly FavoriteKind[] = ['track', 'album', 'artist', 'playlist', 'mix', 'video'];

type Favorites = { [K in FavoriteKind]: Favorite<K>[] };
type FavoriteIds = { [K in FavoriteKind]: ReadonlySet<Id> };

interface LibraryState {
    loaded: boolean;
    favorites: Favorites;
    favoriteIds: FavoriteIds;
    playlists: UserPlaylist[];
    folders: UserFolder[];
    history: HistoryEntry[];
    pinned: PinnedItem[];
    recents: RecentActivity;
    load: () => Promise<void>;
    toggleFavorite: <K extends FavoriteKind>(kind: K, item: FavoriteItems[K]) => Promise<boolean>;
    addToHistory: typeof addToHistory;
    clearHistory: typeof clearHistory;
    createPlaylist: typeof createPlaylist;
    updatePlaylist: typeof updatePlaylist;
    deletePlaylist: typeof deletePlaylist;
    addTracksToPlaylist: typeof addTracksToPlaylist;
    removeTrackFromPlaylist: typeof removeTrackFromPlaylist;
    createFolder: typeof createFolder;
    updateFolder: typeof updateFolder;
    deleteFolder: typeof deleteFolder;
    addPlaylistToFolder: typeof addPlaylistToFolder;
    removePlaylistFromFolder: typeof removePlaylistFromFolder;
    addAlbumToFolder: typeof addAlbumToFolder;
    removeAlbumFromFolder: typeof removeAlbumFromFolder;
    togglePinned: typeof togglePinned;
    addRecent: <K extends keyof RecentActivity>(kind: K, item: RecentActivity[K][number]) => void;
    clearRecents: () => void;
}

const emptyFavorites = (): Favorites => ({ track: [], album: [], artist: [], playlist: [], mix: [], video: [] });

const idsOf = (favorites: Favorites): FavoriteIds => {
    const ids = (kind: FavoriteKind): ReadonlySet<Id> => new Set(favorites[kind].map((item) => item.id));
    return {
        track: ids('track'),
        album: ids('album'),
        artist: ids('artist'),
        playlist: ids('playlist'),
        mix: ids('mix'),
        video: ids('video'),
    };
};

export const useLibrary = create<LibraryState>()((set, get) => {
    const loadFavorites = async (kinds: readonly FavoriteKind[] = KINDS) => {
        const lists = await Promise.all(kinds.map((kind) => getFavorites(kind)));
        const favorites = { ...get().favorites };
        kinds.forEach((kind, i) => Object.assign(favorites, { [kind]: lists[i] }));
        set({ favorites, favoriteIds: idsOf(favorites) });
    };
    const loadPlaylists = async () => set({ playlists: await getPlaylists() });
    const loadFolders = async () => set({ folders: await getFolders() });
    const loadHistory = async () => set({ history: await getHistory() });
    const loadPinned = async () => set({ pinned: await getPinned() });

    const reload = (change: LibraryChange): Promise<unknown> | void => {
        switch (change.type) {
            case 'favorite':
                return loadFavorites([change.kind]);
            case 'history': {
                const { entry } = change;
                set(({ history }) => ({
                    history: entry ? [entry, ...history.filter(({ track }) => track.id !== entry.track.id)] : [],
                }));
                return;
            }
            case 'playlist': {
                const { action, playlist } = change;
                const playlists = get().playlists.filter((item) => item.id !== playlist.id);
                if (action !== 'delete') {
                    const index = playlists.findIndex((item) => item.createdAt <= playlist.createdAt);
                    playlists.splice(index < 0 ? playlists.length : index, 0, { ...playlist, tracks: [] });
                }
                set({ playlists });
                return;
            }
            case 'folder':
                return loadFolders();
            case 'pinned':
                return loadPinned();
            case 'import':
                return get().load();
        }
    };

    let listening = false;

    return {
        loaded: false,
        favorites: emptyFavorites(),
        favoriteIds: idsOf(emptyFavorites()),
        playlists: [],
        folders: [],
        history: [],
        pinned: [],
        recents: getRecents(),

        load: async () => {
            if (!listening) {
                listening = true;
                onLibraryChange((change) => void reload(change));
            }
            const results = await Promise.allSettled([
                ...KINDS.map((kind) => loadFavorites([kind])),
                loadPlaylists(),
                loadFolders(),
                loadHistory(),
                loadPinned(),
            ]);
            set({ loaded: true, recents: getRecents() });
            for (const result of results)
                if (result.status === 'rejected') console.error('Library section failed to load', result.reason);
        },

        toggleFavorite,
        addToHistory,
        clearHistory,
        createPlaylist,
        updatePlaylist,
        deletePlaylist,
        addTracksToPlaylist,
        removeTrackFromPlaylist,
        createFolder,
        updateFolder,
        deleteFolder,
        addPlaylistToFolder,
        removePlaylistFromFolder,
        addAlbumToFolder,
        removeAlbumFromFolder,
        togglePinned,

        addRecent: (kind, item) => {
            addRecent(kind, item);
            set({ recents: getRecents() });
        },

        clearRecents: () => {
            clearRecents();
            set({ recents: getRecents() });
        },
    };
});

export const useIsFavorite = (kind: FavoriteKind, id: Id | null | undefined): boolean =>
    useLibrary((state) => (id ? state.favoriteIds[kind].has(id) : false));
