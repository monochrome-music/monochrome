import { getOne, putOne } from '@/engine/storage/idb';

const BULK_METHODS = ['zip', 'folder', 'individual', 'local'] as const;
export type BulkDownloadMethod = (typeof BULK_METHODS)[number];

export const DEFAULT_FOLDER_TEMPLATE = '{albumTitle} - {albumArtist}';
export const DEFAULT_FILENAME_TEMPLATE = '{trackNumber} - {artist} - {title}';

export interface DownloadSettings {
    bulkDownloadMethod: BulkDownloadMethod;
    folderTemplate: string;
    filenameTemplate: string;
    forceZipBlob: boolean;
    rememberBulkDownloadFolder: boolean;
    downloadSinglesToFolder: boolean;
    writeArtistsSeparately: boolean;
}

export type FolderHandleKey = 'bulk_download_folder_handle' | 'local_folder_handle';

const DEFAULTS: DownloadSettings = {
    bulkDownloadMethod: 'zip',
    folderTemplate: '',
    filenameTemplate: '',
    forceZipBlob: false,
    rememberBulkDownloadFolder: false,
    downloadSinglesToFolder: false,
    writeArtistsSeparately: false,
};

const KEYS = Object.keys(DEFAULTS) as (keyof DownloadSettings)[];
const LEGACY_INDIVIDUAL = 'force-individual-downloads';

let current: DownloadSettings = { ...DEFAULTS };
let loading: Promise<DownloadSettings> | null = null;
const listeners = new Set<(settings: DownloadSettings) => void>();

const resolved = (stored: DownloadSettings): DownloadSettings => ({
    ...stored,
    folderTemplate: stored.folderTemplate || DEFAULT_FOLDER_TEMPLATE,
    filenameTemplate: stored.filenameTemplate || DEFAULT_FILENAME_TEMPLATE,
});

const readInto = async <K extends keyof DownloadSettings>(target: DownloadSettings, key: K): Promise<void> => {
    const value = await getOne<DownloadSettings[K]>('settings', key).catch(() => undefined);
    target[key] = value ?? DEFAULTS[key];
};

const migrateMethod = async (stored: unknown): Promise<BulkDownloadMethod> => {
    if (BULK_METHODS.includes(stored as BulkDownloadMethod)) return stored as BulkDownloadMethod;
    if (!(await getOne<boolean>('settings', LEGACY_INDIVIDUAL).catch(() => false))) return 'zip';
    await putOne('settings', false, LEGACY_INDIVIDUAL);
    await putOne('settings', 'individual', 'bulkDownloadMethod');
    return 'individual';
};

export const loadDownloadSettings = (): Promise<DownloadSettings> => {
    loading ??= (async () => {
        const stored = { ...DEFAULTS };
        await Promise.all(KEYS.map((key) => readInto(stored, key)));
        stored.bulkDownloadMethod = await migrateMethod(stored.bulkDownloadMethod);
        current = stored;
        for (const listener of listeners) listener(getDownloadSettings());
        return getDownloadSettings();
    })();
    return loading;
};

export const getDownloadSettings = (): DownloadSettings => resolved(current);

export const updateDownloadSettings = async (patch: Partial<DownloadSettings>): Promise<void> => {
    current = { ...current, ...patch };
    for (const listener of listeners) listener(getDownloadSettings());
    await Promise.all(
        (Object.keys(patch) as (keyof DownloadSettings)[]).map((key) => putOne('settings', patch[key], key))
    );
};

export const subscribeDownloadSettings = (listener: (settings: DownloadSettings) => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const getFolderHandle = (key: FolderHandleKey): Promise<FileSystemDirectoryHandle | null> =>
    getOne<FileSystemDirectoryHandle | null>('settings', key)
        .then((handle) => handle ?? null)
        .catch(() => null);

type FolderListener = (key: FolderHandleKey, handle: FileSystemDirectoryHandle | null) => void;

const folderListeners = new Set<FolderListener>();

export const subscribeFolderHandles = (listener: FolderListener): (() => void) => {
    folderListeners.add(listener);
    return () => folderListeners.delete(listener);
};

export const saveFolderHandle = async (
    key: FolderHandleKey,
    handle: FileSystemDirectoryHandle | null
): Promise<void> => {
    await putOne('settings', handle, key);
    folderListeners.forEach((listener) => listener(key, handle));
};
