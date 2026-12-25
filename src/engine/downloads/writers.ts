import { isAbortError } from '@/lib/async';
import { abortError } from './errors';
import { saveBlob } from './media';
import { spoolToDisk } from './spool';

export interface WriterEntry {
    name: string;
    lastModified: Date;
    input: Blob | string;
}

export const writerEntry = (name: string, input: Blob | string): WriterEntry => ({
    name,
    lastModified: new Date(),
    input,
});

export interface DownloadWriter {
    write(files: AsyncIterable<WriterEntry>): Promise<void>;
    remainder?: DownloadWriter;
}

const SKIPPED_INDIVIDUALLY = new Set(['m3u', 'm3u8', 'cue', 'jpg', 'png', 'nfo', 'json']);
const INDIVIDUAL_GAP_MS = 500;

let fileSystemWritesBroken = false;

export const isFileSystemWriteBroken = (): boolean => fileSystemWritesBroken;

const asBlob = (input: Blob | string) =>
    typeof input === 'string' ? new Blob([input], { type: 'text/plain' }) : input;

export const individualWriter: DownloadWriter = {
    async write(files) {
        for await (const file of files) {
            const name = file.name.split('/').pop();
            const extension = name?.split('.').pop()?.toLowerCase() ?? '';
            if (!name || SKIPPED_INDIVIDUALLY.has(extension)) continue;
            saveBlob(asBlob(file.input), name);
            await new Promise((resolve) => setTimeout(resolve, INDIVIDUAL_GAP_MS));
        }
    },
};

export const pickZipFile = async (filename: string): Promise<FileSystemFileHandle> => {
    try {
        return await window.showSaveFilePicker({
            suggestedName: filename,
            types: [{ description: 'ZIP Archive', accept: { 'application/zip': ['.zip'] } }],
        });
    } catch (error) {
        throw isAbortError(error) ? error : abortError();
    }
};

export const zipStreamWriter = (handle: FileSystemFileHandle): DownloadWriter => ({
    async write(files) {
        const { downloadZip } = await import('client-zip');
        const writable = await handle.createWritable();
        const body = downloadZip(files).body;
        if (!body) throw new Error('ZIP response body is null');
        await body.pipeTo(writable);
    },
});

export const zipBlobWriter = (filename: string): DownloadWriter => ({
    async write(files) {
        const { downloadZip } = await import('client-zip');
        const body = downloadZip(files).body;
        if (!body) throw new Error('ZIP response body is null');
        saveBlob(await spoolToDisk(body, 'application/zip'), filename);
    },
});

const writeFile = async (root: FileSystemDirectoryHandle, file: WriterEntry) => {
    const parts = file.name.split('/').filter(Boolean);
    const filename = parts.pop();
    if (!filename) return;
    let directory = root;
    for (const part of parts) directory = await directory.getDirectoryHandle(part, { create: true });
    const writable = await (await directory.getFileHandle(filename, { create: true })).createWritable();
    try {
        await writable.write(asBlob(file.input));
        await writable.close();
    } catch (error) {
        await writable.abort();
        throw error;
    }
};

export const folderWriter = (root: FileSystemDirectoryHandle): DownloadWriter => ({
    async write(files) {
        for await (const file of files) await writeFile(root, file);
    },
});

export const hasWritePermission = async (handle: FileSystemDirectoryHandle | null): Promise<boolean> => {
    if (!handle || typeof handle.requestPermission !== 'function') return false;
    try {
        return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
    } catch {
        return false;
    }
};

type FolderPickerId = 'downloads-folder' | 'music-folder';

export const pickFolder = async (
    saved: FileSystemDirectoryHandle | null,
    id: FolderPickerId = 'downloads-folder'
): Promise<FileSystemDirectoryHandle> => {
    if (saved && (await hasWritePermission(saved))) return saved;
    try {
        return await window.showDirectoryPicker({ id, mode: 'readwrite' });
    } catch {
        throw abortError();
    }
};

export const fallbackWriter = (
    primary: DownloadWriter,
    makeFallback: () => DownloadWriter,
    resumable: boolean
): DownloadWriter => ({
    async write(files) {
        const source = files[Symbol.asyncIterator]();
        let current: WriterEntry | null = null;
        let pending = false;
        let consumed = 0;
        let sourceFailed = false;
        const view: AsyncIterable<WriterEntry> = {
            [Symbol.asyncIterator]: () => ({
                next: async () => {
                    pending = false;
                    const result = await source.next().catch((error: unknown) => {
                        sourceFailed = true;
                        throw error;
                    });
                    if (!result.done) {
                        current = result.value;
                        pending = true;
                        consumed += 1;
                    }
                    return result;
                },
                return: async () => ({ done: true, value: undefined }),
            }),
        };
        try {
            await primary.write(view);
            return;
        } catch (error) {
            if (isAbortError(error) || sourceFailed || !(resumable || consumed === 0)) {
                await source.return?.();
                throw error;
            }
            fileSystemWritesBroken = true;
        }
        const replay = pending ? current : null;
        const rest = (async function* () {
            if (replay) yield replay;
            for (;;) {
                const result = await source.next();
                if (result.done) return;
                yield result.value;
            }
        })();
        await makeFallback().write(rest);
    },
});
