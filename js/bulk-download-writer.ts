import { triggerDownload } from './download-utils';

export interface WriterEntry {
    name: string;
    lastModified: Date;
    input: Blob | File | string | ArrayBuffer | Uint8Array;
}

async function loadClientZip() {
    try {
        return await import('client-zip');
    } catch (error) {
        console.error('Failed to load client-zip:', error);
        throw new Error('Failed to load ZIP library');
    }
}

export interface IBulkDownloadWriter {
    write(files: AsyncIterable<WriterEntry>): Promise<void>;
}

class SequentialFileWriter implements IBulkDownloadWriter {
    constructor() {}

    async write(files: AsyncIterable<WriterEntry>): Promise<void> {
        for await (const file of files) {
            const name = file.name?.split('/').pop();
            const ext = name?.split('.').pop().toLowerCase();

            if (!name) {
                console.warn('No name for file entry.', file);
                continue;
            }

            if (['m3u', 'm3u8', 'cue', 'jpg', 'png', 'nfo', 'json'].includes(ext)) {
                continue;
            }

            if (file.input instanceof Blob || file.input instanceof File) {
                triggerDownload(file.input, name);
            } else {
                triggerDownload(new Blob([file.input as BlobPart]), name);
            }
            await new Promise((resolve) => setTimeout(resolve, 500));
        }
    }
}

const sequentialFileWriter = new SequentialFileWriter();

export { sequentialFileWriter as SequentialFileWriter };

export class ZipStreamWriter implements IBulkDownloadWriter {
    constructor(private readonly suggestedFilename: string) {}

    async write(files: AsyncIterable<WriterEntry>): Promise<void> {
        const fileHandle = await window.showSaveFilePicker({
            suggestedName: this.suggestedFilename,
            types: [{ description: 'ZIP Archive', accept: { 'application/zip': ['.zip'] } }],
        });
        const { downloadZip } = await loadClientZip();
        const writable = await fileHandle.createWritable();
        const response = downloadZip(files);
        if (!response.body) throw new Error('ZIP response body is null');
        await response.body.pipeTo(writable);
    }
}

export class ZipBlobWriter implements IBulkDownloadWriter {
    constructor(private readonly filename: string) {}

    async write(files: AsyncIterable<WriterEntry>): Promise<void> {
        const { downloadZip } = await loadClientZip();
        const response = downloadZip(files);
        const blob = await response.blob();
        triggerDownload(blob, this.filename);
    }
}

export class FolderPickerWriter implements IBulkDownloadWriter {
    private constructor(private readonly dirHandle: FileSystemDirectoryHandle) {}

    getDirHandle(): FileSystemDirectoryHandle {
        return this.dirHandle;
    }

    static fromHandle(handle: FileSystemDirectoryHandle): FolderPickerWriter {
        return new FolderPickerWriter(handle);
    }

    static async create(savedHandle?: FileSystemDirectoryHandle | null): Promise<FolderPickerWriter> {
        if (savedHandle) {
            try {
                const permission = await savedHandle.requestPermission({ mode: 'readwrite' });
                if (permission === 'granted') {
                    return new FolderPickerWriter(savedHandle);
                }
            } catch {}
        }

        try {
            const dirHandle: FileSystemDirectoryHandle = await window.showDirectoryPicker({
                mode: 'readwrite',
            });
            return new FolderPickerWriter(dirHandle);
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') {
                throw error;
            }
            throw new DOMException('User cancelled directory picker', 'AbortError');
        }
    }

    async write(files: AsyncIterable<WriterEntry>): Promise<void> {
        for await (const file of files) {
            const parts = file.name.split('/').filter(Boolean);
            if (parts.length === 0) continue;

            let currentDir: FileSystemDirectoryHandle = this.dirHandle;
            for (let i = 0; i < parts.length - 1; i++) {
                currentDir = await currentDir.getDirectoryHandle(parts[i], { create: true });
            }

            const filename = parts[parts.length - 1];
            const fileHandle = await currentDir.getFileHandle(filename, { create: true });
            const writable = await fileHandle.createWritable();

            try {
                const { input } = file;
                if (input instanceof Blob) {
                    await writable.write(input);
                } else if (typeof input === 'string') {
                    await writable.write(new Blob([input], { type: 'text/plain' }));
                } else {
                    const buf =
                        input instanceof Uint8Array
                            ? input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)
                            : input;
                    await writable.write(new Blob([buf as ArrayBuffer]));
                }

                await writable.close();
            } catch (error) {
                await writable.abort();
                throw error;
            }
        }
    }
}

let fileSystemWritesBroken = false;

export function isFileSystemWriteBroken(): boolean {
    return fileSystemWritesBroken;
}

export class FallbackWriter implements IBulkDownloadWriter {
    constructor(
        private readonly primary: IBulkDownloadWriter,
        private readonly makeFallback: () => IBulkDownloadWriter,
        private readonly resumable: boolean
    ) {}

    async write(files: AsyncIterable<WriterEntry>): Promise<void> {
        const source = files[Symbol.asyncIterator]();
        let current: WriterEntry | null = null;
        let pending = false;
        let consumed = 0;
        let sourceError = false;

        const view: AsyncIterable<WriterEntry> = {
            [Symbol.asyncIterator]: () => ({
                next: async () => {
                    pending = false;
                    let result: IteratorResult<WriterEntry>;
                    try {
                        result = await source.next();
                    } catch (error) {
                        sourceError = true;
                        throw error;
                    }
                    if (!result.done) {
                        current = result.value as WriterEntry;
                        pending = true;
                        consumed += 1;
                    }
                    return result;
                },
                return: async () => ({ done: true, value: undefined }),
            }),
        };

        try {
            await this.primary.write(view);
            return;
        } catch (error) {
            const aborted = error instanceof DOMException && error.name === 'AbortError';
            const canResume = this.resumable || consumed === 0;
            if (aborted || sourceError || !canResume) {
                await source.return?.();
                throw error;
            }
            console.warn('File System Access write failed, falling back to browser download:', error);
            fileSystemWritesBroken = true;
        }

        const replay = pending ? current : null;
        const rest = (async function* () {
            if (replay) yield replay;
            while (true) {
                const result = await source.next();
                if (result.done) return;
                yield result.value;
            }
        })();
        await this.makeFallback().write(rest);
    }
}
