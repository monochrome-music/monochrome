import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getAlbumFolder, LocalLibrary } from '../localLibrary.js';

const createStore = () => {
    const values = new Map();
    return {
        getSetting: vi.fn(async (key) => values.get(key)),
        // Folder handles and pictures cannot be copied as JSON, so the store keeps a structured clone as IndexedDB does
        saveSetting: vi.fn(async (key, value) => void values.set(key, structuredClone(value))),
    };
};

const createFile = (path, { size = 4, modified = 1 } = {}) => {
    const file = new File([new Uint8Array(size)], path.split('/').pop(), { lastModified: modified });
    Object.defineProperty(file, 'webkitRelativePath', { value: path });
    return file;
};

const TAGS = {
    '01 First.flac': { title: 'First', artist: 'Band', albumTitle: 'Debut', trackNumber: 1, releaseDate: '2019' },
    '02 Second.flac': {
        title: 'Second',
        artist: 'Band; Guest',
        albumTitle: 'Debut',
        trackNumber: 2,
        releaseDate: '2019',
        replayGain: { trackReplayGain: '-7.25 dB' },
    },
};
const readTags = vi.fn(async (_file, name) => TAGS[name] || {});

async function createFolder(name, files) {
    const top = await navigator.storage.getDirectory();
    await top.removeEntry(name, { recursive: true }).catch(() => {});
    const root = await top.getDirectoryHandle(name, { create: true });
    for (const path of files) {
        const parts = path.split('/');
        let directory = root;
        for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part, { create: true });
        const writable = await (await directory.getFileHandle(parts.at(-1), { create: true })).createWritable();
        await writable.write(path);
        await writable.close();
    }
    return root;
}

describe('local library', () => {
    beforeEach(() => vi.clearAllMocks());

    test('groups files into albums and artists with tags, and falls back to names', async () => {
        const library = new LocalLibrary({ store: createStore(), readTags });
        await library.addFiles([
            createFile('Music/Debut/02 Second.flac'),
            createFile('Music/Debut/01 First.flac'),
            createFile('Music/Loose/07 - Untagged Song.mp3'),
            createFile('Music/Debut/notes.txt'),
        ]);

        expect(library.tracks).toHaveLength(3);
        const debut = library.albums.find(({ title }) => title === 'Debut');
        expect(debut.tracks.map(({ title }) => title)).toEqual(['First', 'Second']);
        expect(debut.tracks[1].replayGain).toEqual({ trackReplayGain: -7.25 });
        expect(library.artists.map(({ name }) => name)).toEqual(['Band', 'Guest', 'Unknown Artist']);
        const loose = library.albums.find(({ title }) => title === 'Loose').tracks[0];
        expect(loose).toMatchObject({ title: 'Untagged Song', trackNumber: 7 });
    });

    test('keeps two releases with one title apart and joins the discs of one release', async () => {
        const library = new LocalLibrary({
            store: createStore(),
            readTags: async () => ({ albumTitle: 'Live', artist: 'Band' }),
        });
        await library.addFiles([
            createFile('Music/Live (2001)/a.flac'),
            createFile('Music/Live (2011)/CD1/a.flac'),
            createFile('Music/Live (2011)/CD 2/a.flac'),
        ]);
        expect(library.albums.map(({ tracks }) => tracks.map(({ volumeNumber }) => volumeNumber))).toEqual(
            expect.arrayContaining([[1], [1, 2]])
        );
        expect(library.albums).toHaveLength(2);
        expect(getAlbumFolder('Music/Live/Disc 2/a.flac')).toBe('Music/Live');
    });

    test('remembers a folder, reads only changed files again, and opens a file after a reload', async () => {
        const store = createStore();
        const handle = await createFolder('Library', ['Debut/01 First.flac', 'Debut/02 Second.flac']);
        window.showDirectoryPicker = async () => handle;
        const library = new LocalLibrary({ store, readTags });
        await library.pickFolder();
        const id = library.tracks[0].id;
        expect(readTags).toHaveBeenCalledTimes(2);

        await createFolder('Unused', []);
        const debut = await handle.getDirectoryHandle('Debut');
        const added = await (await debut.getFileHandle('03 Third.flac', { create: true })).createWritable();
        await added.close();
        await debut.removeEntry('02 Second.flac');

        const reopened = new LocalLibrary({ store, readTags });
        await reopened.whenReady();
        expect(reopened.tracks.map((track) => track.id)).toContain(id);
        expect(await (await reopened.getFile({ id })).text()).toBe('Debut/01 First.flac');

        await reopened.rescan();
        expect(readTags).toHaveBeenCalledTimes(3);
        expect(reopened.tracks.map(({ title }) => title).sort()).toEqual(['First', 'Third']);

        await reopened.pickFolder();
        expect(reopened.folders).toHaveLength(1);
        await reopened.removeFolder(reopened.folders[0].id);
        expect(reopened.tracks).toEqual([]);
        expect((await store.getSetting('local_folders')).length).toBe(0);
        // Removing a folder from the library leaves its files alone
        await expect(debut.getFileHandle('01 First.flac')).resolves.toBeTruthy();
    });

    test('waits for permission without losing the saved library', async () => {
        const store = createStore();
        const handle = await createFolder('Locked', ['01 First.flac']);
        window.showDirectoryPicker = async () => handle;
        await new LocalLibrary({ store, readTags }).pickFolder();

        const library = new LocalLibrary({ store, readTags });
        await library.whenReady();
        const [folder] = library.folders;
        folder.handle = { name: 'Locked', queryPermission: async () => 'prompt', isSameEntry: async () => true };
        await library.rescan();
        expect(library.needsPermission).toBe(true);
        expect(library.tracks).toHaveLength(1);
        await expect(library.getFile(library.tracks[0])).rejects.toThrow();
    });

    test('refreshes saved tracks and marks the ones that are gone', async () => {
        const library = new LocalLibrary({ store: createStore(), readTags });
        await library.addFiles([createFile('Music/Debut/01 First.flac')]);
        const [track] = library.tracks;
        expect(library.refresh({ id: track.id, title: 'Old', isUnavailable: true })).toMatchObject({
            title: 'First',
            isLocal: true,
            isUnavailable: false,
        });
        expect(library.refresh({ id: 'local-gone' }).isUnavailable).toBe(true);
        const catalogTrack = { id: 12 };
        expect(library.refresh(catalogTrack)).toBe(catalogTrack);
    });

    test('finds songs by words from the title, artist, and album in any order', async () => {
        const library = new LocalLibrary({ store: createStore(), readTags });
        await library.addFiles([createFile('Music/Debut/01 First.flac'), createFile('Music/Debut/02 Second.flac')]);
        expect(library.search('band second').tracks.map(({ title }) => title)).toEqual(['Second']);
        expect(library.search('debut').albums).toHaveLength(1);
        expect(library.search('nothing').tracks).toEqual([]);
    });
});
