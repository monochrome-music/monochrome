import type { OfflineIndex } from './model';

const DIR = 'offline';
const INDEX = 'index.json';

export const offlineSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.storage?.getDirectory === 'function' &&
    typeof FileSystemFileHandle !== 'undefined' &&
    'createWritable' in FileSystemFileHandle.prototype;

let root: Promise<FileSystemDirectoryHandle> | null = null;

const directory = () =>
    (root ??= navigator.storage.getDirectory().then((opfs) => opfs.getDirectoryHandle(DIR, { create: true })));

export const writeFile = async (name: string, data: Blob | string): Promise<number> => {
    const handle = await (await directory()).getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    try {
        await writable.write(data);
        await writable.close();
    } catch (error) {
        await writable.abort();
        throw error;
    }
    return (await handle.getFile()).size;
};

export const readFile = async (name: string): Promise<File> =>
    (await (await directory()).getFileHandle(name)).getFile();

export const listFiles = async (): Promise<Map<string, number>> => {
    const sizes = new Map<string, number>();
    for await (const handle of (await directory()).values()) {
        if (handle.kind === 'file' && handle.name !== INDEX) sizes.set(handle.name, (await handle.getFile()).size);
    }
    return sizes;
};

export const deleteFiles = async (names: readonly string[]): Promise<void> => {
    const dir = await directory();
    await Promise.all(names.map((name) => dir.removeEntry(name)));
};

export const readIndex = async (): Promise<OfflineIndex | null> => {
    const dir = await directory();
    const handle = await dir.getFileHandle(INDEX, { create: true });
    const text = await (await handle.getFile()).text();
    return text ? (JSON.parse(text) as OfflineIndex) : null;
};

export const writeIndex = (index: OfflineIndex): Promise<number> => writeFile(INDEX, JSON.stringify(index));

export const clearFiles = async (): Promise<void> => {
    const opfs = await navigator.storage.getDirectory();
    await directory();
    root = null;
    await opfs.removeEntry(DIR, { recursive: true });
};
