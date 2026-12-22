import { uuid } from '@/lib/id';

const DIRECTORY = 'download-spool';
const PART_BYTES = 32 * 1024 * 1024;
const STALE_MS = 24 * 60 * 60 * 1000;

const openDirectory = async (): Promise<FileSystemDirectoryHandle | null> => {
    try {
        const root = await navigator.storage.getDirectory();
        return await root.getDirectoryHandle(DIRECTORY, { create: true });
    } catch {
        return null;
    }
};

const removeStale = async (directory: FileSystemDirectoryHandle): Promise<void> => {
    for await (const [name, handle] of directory.entries()) {
        if (handle.kind !== 'file') continue;
        const { lastModified } = await (handle as FileSystemFileHandle).getFile();
        if (Date.now() - lastModified > STALE_MS) await directory.removeEntry(name);
    }
};

const writePart = async (directory: FileSystemDirectoryHandle, name: string, data: Blob): Promise<File> => {
    const handle = await directory.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    try {
        await writable.write(data);
        await writable.close();
    } catch (error) {
        await writable.abort().catch(() => undefined);
        throw error;
    }
    return handle.getFile();
};

export const cleanSpool = async (): Promise<void> => {
    const directory = await openDirectory();
    if (directory) await removeStale(directory).catch(() => undefined);
};

export const spoolToDisk = async (body: ReadableStream<Uint8Array<ArrayBuffer>>, type: string): Promise<Blob> => {
    const id = uuid();
    const parts: Blob[] = [];
    let directory = await openDirectory();
    let pending: Uint8Array<ArrayBuffer>[] = [];
    let pendingBytes = 0;
    const flush = async () => {
        const data = new Blob(pending);
        pending = [];
        pendingBytes = 0;
        const file = directory && (await writePart(directory, `${id}-${parts.length}`, data).catch(() => null));
        if (!file) directory = null;
        parts.push(file || data);
    };
    const discard = async () => {
        const names = parts.map((_, index) => `${id}-${index}`);
        for (const name of names) await directory?.removeEntry(name).catch(() => undefined);
    };
    const reader = body.getReader();
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            pending.push(value);
            pendingBytes += value.byteLength;
            if (pendingBytes >= PART_BYTES) await flush();
        }
    } catch (error) {
        await discard();
        throw error;
    }
    return new Blob([...parts, ...pending], { type });
};
