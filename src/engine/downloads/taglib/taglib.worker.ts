import { FileRef } from '@dantheman827/taglib-ts/fileRef.js';
import { BlobStream } from '@dantheman827/taglib-ts/toolkit/blobStream.js';
import { ChunkedByteVectorStream } from '@dantheman827/taglib-ts/toolkit/chunkedByteVectorStream.js';
import { ReadStyle } from '@dantheman827/taglib-ts/toolkit/types.js';
import { writeTags } from './tags';
import type { TagLibRequest, TagLibResponse } from './protocol';

const open = async (blob: Blob): Promise<FileRef> => {
    const ref = await FileRef.open(new BlobStream(blob), true, ReadStyle.Average);
    if (!ref.isValid) throw new Error('Unsupported or corrupt audio file');
    return ref;
};

const savedBlob = (ref: FileRef, type: string): Blob => {
    const stream = ref.file()?.stream();
    if (stream instanceof BlobStream) return new Blob([stream.toBlob()], { type });
    if (stream instanceof ChunkedByteVectorStream) return new Blob([new Uint8Array(stream.data().data)], { type });
    throw new Error('Unexpected stream after saving tags');
};

const handle = async (request: TagLibRequest): Promise<TagLibResponse> => {
    const ref = await open(request.blob);
    writeTags(ref, request.tags);
    await ref.save();
    return { id: request.id, type: 'write', blob: savedBlob(ref, request.blob.type) };
};

self.onmessage = async ({ data }: MessageEvent<TagLibRequest>) => {
    try {
        self.postMessage(await handle(data));
    } catch (error) {
        self.postMessage({
            id: data.id,
            type: 'error',
            message: error instanceof Error ? error.message : String(error),
        } satisfies TagLibResponse);
    }
};
