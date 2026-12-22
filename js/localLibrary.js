// Music folders on this device: which folders were added, what is in them, and how to open a file.
// Tags are read once and kept in IndexedDB. Files stay where they are and are never uploaded.
import { db } from './db.js';
import { filterItems } from './listSort.js';
import { formatKeyShort, parseKey } from './musicalKey.js';

const AUDIO_FILE = /\.(flac|mp3|m4a|mp4|aac|ogg|oga|opus|wav)$/i;
const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;
const COVER_NAME = /^(cover|folder|front|album|artwork)\./i;
const DISC_FOLDER = /^(cd|dis[ck])\s*\d+$/i;
const FOLDERS_KEY = 'local_folders';
const DOWNLOAD_FOLDER_KEY = 'local_folder_handle';
const PARALLEL_READS = 8;
const COVER_SIZE = 640;
/** Raise this when records hold more tags, so files that did not change are read once more. */
const RECORD_VERSION = 3;
const UNKNOWN_ARTIST = 'Unknown Artist';
const UNKNOWN_ALBUM = 'Unknown Album';

const indexKey = (folderId) => `local_index_${folderId}`;
const isLocalId = (id) => String(id ?? '').startsWith('local-');

/** A short, stable ID from text (cyrb53). The same file keeps its ID between visits. */
export function hashText(text) {
    let a = 0xdeadbeef;
    let b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        a = Math.imul(a ^ code, 2654435761);
        b = Math.imul(b ^ code, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** The folder of an album. Numbered disc folders belong to the album above them. */
export function getAlbumFolder(path) {
    const folders = path.split('/').slice(0, -1);
    if (DISC_FOLDER.test(folders.at(-1) || '')) folders.pop();
    return folders.join('/');
}

const getAlbumKey = ({ path, album }) => `${getAlbumFolder(path)}|${album}`;

/** Turns tags into a saved record. The file name stands in for tags that are missing. */
export function createRecord(path, file, tags = {}) {
    const fileName = path
        .split('/')
        .pop()
        .replace(/\.[^.]+$/, '');
    const [, number, name] = fileName.match(/^(\d{1,3})[\s.\-_]+(.+)$/) || [null, null, fileName];
    const folders = path.split('/').slice(0, -1);
    const discFolder = folders.at(-1)?.match(DISC_FOLDER) ? parseInt(folders.at(-1).match(/\d+/)[0], 10) : null;
    const artists = (tags.artist || '')
        .split(';')
        .map((artist) => artist.trim())
        .filter(Boolean);
    const key = parseKey(tags.key);
    return {
        version: RECORD_VERSION,
        path,
        size: file.size,
        modified: file.lastModified,
        title: tags.title || name,
        artists: artists.length ? artists : [tags.albumArtist || UNKNOWN_ARTIST],
        albumArtist: tags.albumArtist || artists[0] || UNKNOWN_ARTIST,
        album: tags.albumTitle || getAlbumFolder(path).split('/').pop() || UNKNOWN_ALBUM,
        releaseDate: tags.releaseDate || null,
        trackNumber: tags.trackNumber || (number ? Number(number) : null),
        discNumber: tags.discNumber || discFolder || 1,
        duration: tags.duration || 0,
        isExplicit: Boolean(tags.explicit),
        bpm: tags.bpm > 0 ? tags.bpm : null,
        key: key && formatKeyShort(key),
        isrc: tags.isrc || null,
        genre: tags.genre || null,
        bitrate: tags.bitrate || null,
        sampleRate: tags.sampleRate || null,
        replayGain: tags.replayGain
            ? Object.fromEntries(Object.entries(tags.replayGain).map(([key, value]) => [key, parseFloat(value)]))
            : null,
    };
}

/** Lists every file of a folder handle with its path. */
async function* walkHandle(directory, prefix) {
    for await (const entry of directory.values()) {
        const path = `${prefix}/${entry.name}`;
        if (entry.kind === 'directory') yield* walkHandle(entry, path);
        else if (AUDIO_FILE.test(entry.name) || IMAGE_FILE.test(entry.name)) yield { path, handle: entry };
    }
}

async function shrinkCover(blob) {
    try {
        const bitmap = await createImageBitmap(blob);
        const scale = Math.min(1, COVER_SIZE / Math.max(bitmap.width, bitmap.height));
        const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
    } catch {
        return blob;
    }
}

class LocalItemMissingError extends Error {
    constructor(label) {
        super(`The local ${label.toLowerCase()} is not in the library`);
        this.userMessage = `This ${label} Is Not in Your Music Folders. Add Its Folder Again Under Local Files in Your Library.`;
    }
}

export class LocalLibrary extends EventTarget {
    constructor({ store = db, readTags = null } = {}) {
        super();
        this.store = store;
        this.readTags =
            readTags ||
            (async (file, name) => {
                const { getMetadataWithTagLib } = await import('./taglib.ts');
                return getMetadataWithTagLib(file, name, true);
            });
        this.folders = [];
        this.tracks = [];
        this.albums = [];
        this.artists = [];
        this.byId = new Map();
        this._records = new Map();
        this.progress = null;
        this.isLoaded = false;
        this._sources = new Map();
        this._coverUrls = new Map();
        this._scan = Promise.resolve();
    }

    /** Whether the browser wants to be asked again before a saved folder can be read. */
    get needsPermission() {
        return this.folders.some((folder) => folder.isLocked);
    }

    get canRememberFolders() {
        return 'showDirectoryPicker' in window;
    }

    /** Resolves once the saved library can be read. Folders are not looked at yet. */
    whenReady() {
        this._ready ??= this._loadSaved();
        return this._ready;
    }

    async _loadSaved() {
        this.folders = (await this.store.getSetting(FOLDERS_KEY)) || [];
        for (const folder of this.folders) {
            folder.index = (await this.store.getSetting(indexKey(folder.id))) || { records: [], covers: {} };
        }
        this._build();
        this.isLoaded = true;
        this._announce();
    }

    /** The folder that downloads are saved to is part of the library. */
    async _adoptDownloadFolder() {
        const handle = await this.store.getSetting(DOWNLOAD_FOLDER_KEY);
        if (handle && !(await this._findFolder(handle))) await this._registerFolder(handle);
    }

    async _findFolder(handle) {
        for (const folder of this.folders) {
            if (folder.handle && (await folder.handle.isSameEntry(handle))) return folder;
        }
        return null;
    }

    async _registerFolder(handle) {
        const folder = {
            id: hashText(`${handle.name}-${Date.now()}-${this.folders.length}`),
            name: handle.name,
            handle,
            index: { records: [], covers: {} },
        };
        this.folders.push(folder);
        await this._saveFolders();
        return folder;
    }

    async _saveFolders() {
        await this.store.saveSetting(
            FOLDERS_KEY,
            this.folders.filter(({ handle }) => handle).map(({ id, name, handle }) => ({ id, name, handle }))
        );
    }

    /** Opens the folder picker. Rejects with an AbortError when the person closes it. */
    async pickFolder() {
        const handle = await window.showDirectoryPicker({ id: 'music-folder', mode: 'read' });
        await this.whenReady();
        const folder = (await this._findFolder(handle)) || (await this._registerFolder(handle));
        if (!(await this.store.getSetting(DOWNLOAD_FOLDER_KEY))) {
            await this.store.saveSetting(DOWNLOAD_FOLDER_KEY, handle);
        }
        await this._queueScan(folder);
    }

    /**
     * Adds a folder that came from a file field. Browsers without folder access hand over the files for this visit
     * only, so nothing is saved.
     *
     * @param {File[]} files
     */
    async addFiles(files) {
        const name = files[0]?.webkitRelativePath.split('/')[0];
        if (!name) return;
        await this.whenReady();
        const entries = files
            .map((file) => ({ path: file.webkitRelativePath, file }))
            .filter(({ path }) => AUDIO_FILE.test(path) || IMAGE_FILE.test(path));
        let folder = this.folders.find((other) => !other.handle && other.name === name);
        if (!folder) {
            folder = { id: hashText(name), name, handle: null, index: { records: [], covers: {} } };
            this.folders.push(folder);
        }
        folder.entries = entries;
        await this._queueScan(folder);
    }

    async removeFolder(folderId) {
        const folder = this.folders.find(({ id }) => id === folderId);
        if (!folder) return;
        folder.isRemoved = true;
        this.folders = this.folders.filter((other) => other !== folder);
        const downloadFolder = await this.store.getSetting(DOWNLOAD_FOLDER_KEY);
        if (downloadFolder && folder.handle && (await folder.handle.isSameEntry(downloadFolder))) {
            await this.store.saveSetting(DOWNLOAD_FOLDER_KEY, null);
        }
        await this._saveFolders();
        await this.store.saveSetting(indexKey(folder.id), null);
        this._build();
        this._announce();
    }

    /** Looks for new, changed, and deleted files in every folder. */
    async rescan({ canAsk = false } = {}) {
        await this.whenReady();
        await this._adoptDownloadFolder();
        await Promise.all(this.folders.map((folder) => this._queueScan(folder, canAsk)));
    }

    _queueScan(folder, canAsk = true) {
        const task = this._scan.then(() => this._scanFolder(folder, canAsk));
        this._scan = task.catch(() => {});
        return task;
    }

    async _hasAccess(handle, canAsk) {
        const options = { mode: 'read' };
        if ((await handle.queryPermission?.(options)) === 'prompt') {
            if (!canAsk || !navigator.userActivation?.isActive) return false;
            return (await handle.requestPermission(options)) === 'granted';
        }
        return (await handle.queryPermission?.(options)) !== 'denied';
    }

    async _scanFolder(folder, canAsk) {
        if (folder.isRemoved) return;
        if (folder.handle && !(await this._hasAccess(folder.handle, canAsk))) {
            folder.isLocked = true;
            this._announce();
            return;
        }
        folder.isLocked = false;
        this.progress = { folder: folder.name, done: 0, total: 0 };
        this._announce();
        try {
            const entries = [...(folder.entries || [])];
            if (folder.handle) for await (const entry of walkHandle(folder.handle, folder.name)) entries.push(entry);
            const audio = entries.filter(({ path }) => AUDIO_FILE.test(path));
            const images = entries.filter(({ path }) => IMAGE_FILE.test(path));
            const known = new Map(folder.index.records.map((record) => [record.path, record]));
            const covers = { ...folder.index.covers };
            const records = [];
            let isChanged = audio.length !== known.size;
            this.progress.total = audio.length;

            let next = 0;
            const readNext = async () => {
                while (next < audio.length && !folder.isRemoved) {
                    const entry = audio[next++];
                    try {
                        const file = entry.file || (await entry.handle.getFile());
                        const saved = known.get(entry.path);
                        const isUnchanged =
                            saved?.version === RECORD_VERSION &&
                            saved.size === file.size &&
                            saved.modified === file.lastModified;
                        isChanged ||= !isUnchanged;
                        records.push(isUnchanged ? saved : await this._readFile(entry.path, file, images, covers));
                        this._sources.set(entry.path, entry);
                    } catch (error) {
                        console.warn('Failed to read the local file:', entry.path, error);
                    }
                    this.progress.done++;
                    this._announceSoon();
                }
            };
            await Promise.all(Array.from({ length: PARALLEL_READS }, readNext));
            if (folder.isRemoved) return;

            if (!isChanged) return;
            const albumKeys = new Set(records.map(getAlbumKey));
            for (const key of Object.keys(covers)) if (!covers[key] || !albumKeys.has(key)) delete covers[key];
            folder.index = { records, covers };
            this._build();
            if (folder.handle) await this.store.saveSetting(indexKey(folder.id), folder.index);
        } finally {
            this.progress = null;
            this._announce();
        }
    }

    async _readFile(path, file, images, covers) {
        const tags = await this.readTags(file, path.split('/').pop()).catch((error) => {
            console.warn('Failed to read the tags of', path, error);
            return {};
        });
        const record = createRecord(path, file, tags);
        const key = getAlbumKey(record);
        if (!(key in covers)) {
            // Reserved first, so files read at the same time do not make the same cover again
            covers[key] = null;
            const source = tags.cover
                ? new Blob([tags.cover.data], { type: tags.cover.type })
                : await this._findFolderImage(getAlbumFolder(path), images);
            if (source) covers[key] = await shrinkCover(source);
            else delete covers[key];
        }
        return record;
    }

    async _findFolderImage(albumFolder, images) {
        const nearby = images.filter((image) => getAlbumFolder(image.path) === albumFolder);
        const image = nearby.find(({ path }) => COVER_NAME.test(path.split('/').pop())) || nearby[0];
        return image && (image.file || image.handle.getFile());
    }

    _getCoverUrl(blob) {
        if (!blob) return null;
        if (!this._coverUrls.has(blob)) this._coverUrls.set(blob, URL.createObjectURL(blob));
        return this._coverUrls.get(blob);
    }

    /** Rebuilds the track, album, and artist lists from the saved records. */
    _build() {
        const albums = new Map();
        const artists = new Map();
        const getArtist = (name) => {
            const key = name.toLowerCase();
            if (!artists.has(key)) {
                artists.set(key, {
                    id: `local-${hashText(key)}`,
                    name,
                    isLocal: true,
                    picture: null,
                    albums: [],
                    tracks: [],
                });
            }
            return artists.get(key);
        };
        const credit = ({ id, name }) => ({ id, name });

        this.tracks = [];
        this._records = new Map();
        for (const { index } of this.folders) {
            for (const record of index.records) {
                const albumKey = getAlbumKey(record);
                if (!albums.has(albumKey)) {
                    const artist = getArtist(record.albumArtist);
                    const album = {
                        id: `local-${hashText(albumKey)}`,
                        title: record.album,
                        artist: credit(artist),
                        cover: this._getCoverUrl(index.covers[albumKey]),
                        releaseDate: record.releaseDate,
                        isLocal: true,
                        tracks: [],
                    };
                    albums.set(albumKey, album);
                    artist.albums.push(album);
                    artist.picture ||= album.cover;
                }
                const album = albums.get(albumKey);
                const credits = record.artists.map(getArtist);
                const track = {
                    id: `local-${hashText(record.path)}`,
                    title: record.title,
                    artist: credit(credits[0]),
                    artists: credits.map(credit),
                    album: {
                        id: album.id,
                        title: album.title,
                        artist: album.artist,
                        cover: album.cover,
                        releaseDate: album.releaseDate,
                    },
                    trackNumber: record.trackNumber,
                    volumeNumber: record.discNumber,
                    duration: record.duration,
                    explicit: record.isExplicit,
                    replayGain: record.replayGain,
                    isrc: record.isrc,
                    bpm: record.bpm,
                    key: record.key,
                    genre: record.genre,
                    bitrate: record.bitrate,
                    sampleRate: record.sampleRate,
                    format: record.path.split('.').pop().toUpperCase(),
                    modifiedAt: record.modified,
                    isLocal: true,
                    path: record.path,
                };
                this._records.set(track.id, record);
                album.genre ||= record.genre;
                album.modifiedAt = Math.max(album.modifiedAt || 0, record.modified);
                album.tracks.push(track);
                credits.forEach((artist) => {
                    artist.tracks.push(track);
                    artist.picture ||= album.cover;
                });
                this.tracks.push(track);
            }
        }

        const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
        const byPosition = (a, b) =>
            a.volumeNumber - b.volumeNumber || (a.trackNumber || 0) - (b.trackNumber || 0) || byName(a.path, b.path);
        const byRelease = (a, b) =>
            byName(String(a.releaseDate || ''), String(b.releaseDate || '')) || byName(a.title, b.title);
        albums.forEach((album) => {
            album.tracks.sort(byPosition);
            album.numberOfTracks = album.tracks.length;
        });
        artists.forEach((artist) => artist.albums.sort((a, b) => byRelease(b, a)));
        this.albums = [...albums.values()].sort((a, b) => byName(a.artist.name, b.artist.name) || byRelease(a, b));
        this.artists = [...artists.values()].sort((a, b) => byName(a.name, b.name));
        this.tracks = this.albums.flatMap((album) => album.tracks);
        this.byId = new Map([...this.tracks, ...this.albums, ...this.artists].map((item) => [item.id, item]));

        const used = new Set(this.folders.flatMap(({ index }) => Object.values(index.covers)));
        for (const [blob, url] of this._coverUrls) {
            if (used.has(blob)) continue;
            URL.revokeObjectURL(url);
            this._coverUrls.delete(blob);
        }
    }

    _announce() {
        this.dispatchEvent(new Event('change'));
    }

    _announceSoon() {
        this._announceTimer ??= setTimeout(() => {
            this._announceTimer = null;
            if (this.progress) this._announce();
        }, 250);
    }

    /** Returns the album and its tracks in the shape the catalog uses. */
    getAlbum(id) {
        const album = this.byId.get(id);
        if (!album) throw new LocalItemMissingError('Album');
        return { album, tracks: [...album.tracks] };
    }

    getArtist(id) {
        const artist = this.byId.get(id);
        if (!artist) throw new LocalItemMissingError('Artist');
        return { ...artist, eps: [], tracks: [...artist.tracks] };
    }

    /**
     * Refreshes a track that was saved elsewhere, such as in the queue or the history. Its cover address is only valid
     * for one visit. A track that left the library can no longer be played.
     */
    refresh(track) {
        if (!isLocalId(track?.id)) return track;
        const current = this.byId.get(track.id);
        if (current) return { ...track, ...current, isUnavailable: false };
        return this.isLoaded ? { ...track, isLocal: true, isUnavailable: true } : { ...track, isLocal: true };
    }

    /** Opens the file of a track. Asks for access to its folder again when the browser wants that. */
    async getFile(track, { canAsk = true } = {}) {
        const { path } = this.byId.get(track.id) || track;
        let source = this._sources.get(path);
        if (!source) {
            const [rootName, ...parts] = path.split('/');
            const folder = this.folders.find(
                ({ handle, index }) => handle?.name === rootName && index.records.some((record) => record.path === path)
            );
            if (!folder || !(await this._hasAccess(folder.handle, canAsk))) throw new Error('No access to the folder');
            let directory = folder.handle;
            for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part);
            source = { path, handle: await directory.getFileHandle(parts.at(-1)) };
            this._sources.set(path, source);
            if (folder.isLocked) void this.rescan();
        }
        return source.file || source.handle.getFile();
    }

    /** Finds tracks, albums, and artists that contain every word of the query. */
    search(query) {
        const find = (items) => filterItems(items, { query });
        return { tracks: find(this.tracks), albums: find(this.albums), artists: find(this.artists) };
    }
}

export { isLocalId };
export const localLibrary = new LocalLibrary();
