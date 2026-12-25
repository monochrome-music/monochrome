import { savedMediaUrl } from '@/engine/audio/media-url';
import type { OfflineIndex } from './model';

const DIR = 'offline';
const INDEX = 'index.json';

type Invoke = (cmd: string, args?: unknown, options?: { headers: Record<string, string> }) => Promise<unknown>;

interface TauriInternals {
    invoke?: Invoke;
    convertFileSrc?: (path: string, protocol?: string) => string;
}

const tauri =
    typeof window !== 'undefined'
        ? (window as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__
        : undefined;

const native =
    typeof tauri?.invoke === 'function' && typeof tauri.convertFileSrc === 'function'
        ? { invoke: tauri.invoke, convertFileSrc: tauri.convertFileSrc }
        : null;

const opfsSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.storage?.getDirectory === 'function' &&
    typeof FileSystemFileHandle !== 'undefined' &&
    'createWritable' in FileSystemFileHandle.prototype;

export const offlineSupported = !!native || opfsSupported;

let root: Promise<FileSystemDirectoryHandle> | null = null;

const directory = () =>
    (root ??= navigator.storage.getDirectory().then((opfs) => opfs.getDirectoryHandle(DIR, { create: true })));

let nativeDir: Promise<string> | null = null;

const nativePath = async (name: string): Promise<string> => {
    const dir = await (nativeDir ??= native!.invoke('offline_dir').then(String));
    const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
    return dir.endsWith(sep) ? dir + name : dir + sep + name;
};

export const fileUrl = async (name: string): Promise<string | null> =>
    native ? native.convertFileSrc(await nativePath(name), 'asset') : null;

const streamsFileUrls = !(
    typeof navigator !== 'undefined' &&
    /linux/i.test(navigator.userAgent) &&
    !/android/i.test(navigator.userAgent)
);

export const playableFileUrl = async (name: string): Promise<string | null> =>
    streamsFileUrls ? fileUrl(name) : savedMediaUrl(name);

export const writeFile = async (name: string, data: Blob | string): Promise<number> => {
    if (native) {
        const bytes = new Uint8Array(await new Blob([data]).arrayBuffer());
        const written = Number(await native.invoke('offline_save', bytes, { headers: { 'x-name': name } }));
        if (written !== bytes.length) {
            await native.invoke('offline_delete', { names: [name] });
            throw new Error(`offline file ${name}: saved ${written} of ${bytes.length} bytes`);
        }
        return written;
    }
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

export const readFile = async (name: string): Promise<File> => {
    if (native) {
        const response = await fetch((await fileUrl(name))!);
        if (!response.ok) throw new Error(`offline file ${name}: ${response.status}`);
        return new File([await response.blob()], name);
    }
    return (await (await directory()).getFileHandle(name)).getFile();
};

export const listFiles = async (): Promise<Map<string, number>> => {
    if (native) {
        const files = (await native.invoke('offline_files')) as [string, number][];
        return new Map(files.filter(([name]) => name !== INDEX));
    }
    const sizes = new Map<string, number>();
    for await (const handle of (await directory()).values()) {
        if (handle.kind === 'file' && handle.name !== INDEX) sizes.set(handle.name, (await handle.getFile()).size);
    }
    return sizes;
};

export const deleteFiles = async (names: readonly string[]): Promise<void> => {
    if (native) {
        await native.invoke('offline_delete', { names });
        return;
    }
    const dir = await directory();
    await Promise.all(names.map((name) => dir.removeEntry(name)));
};

export const readIndex = async (): Promise<OfflineIndex | null> => {
    if (native) return ((await native.invoke('offline_index_read')) as OfflineIndex | null) ?? null;
    const dir = await directory();
    const handle = await dir.getFileHandle(INDEX, { create: true });
    const text = await (await handle.getFile()).text();
    return text ? (JSON.parse(text) as OfflineIndex) : null;
};

export const writeIndex = async (index: OfflineIndex): Promise<number> => {
    if (native) {
        await native.invoke('offline_index_write', { index });
        return 0;
    }
    return writeFile(INDEX, JSON.stringify(index));
};

export const clearFiles = async (): Promise<void> => {
    if (native) {
        await native.invoke('offline_clear');
        return;
    }
    const opfs = await navigator.storage.getDirectory();
    await directory();
    root = null;
    await opfs.removeEntry(DIR, { recursive: true });
};
