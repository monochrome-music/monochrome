import { TagLibError } from '../errors';
import type { TagData, TagLibRequest, TagLibResponse } from './protocol';

export type { TagCover, TagData } from './protocol';

type Pending = { resolve: (response: TagLibResponse) => void; reject: (error: Error) => void };

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, Pending>();

const failAll = (error: Error) => {
    for (const entry of pending.values()) entry.reject(error);
    pending.clear();
    worker?.terminate();
    worker = null;
};

const getWorker = (): Worker => {
    if (worker) return worker;
    const created = new Worker(new URL('./taglib.worker.ts', import.meta.url), { type: 'module' });
    created.onmessage = ({ data }: MessageEvent<TagLibResponse>) => {
        const entry = pending.get(data.id);
        pending.delete(data.id);
        if (data.type === 'error') entry?.reject(new TagLibError(data.message));
        else entry?.resolve(data);
    };
    created.onerror = (event) => failAll(new TagLibError(event.message || 'TagLib worker crashed'));
    worker = created;
    return created;
};

const call = (request: TagLibRequest): Promise<TagLibResponse> =>
    new Promise((resolve, reject) => {
        pending.set(request.id, { resolve, reject });
        getWorker().postMessage(request);
    });

export const writeAudioTags = async (blob: Blob, tags: TagData): Promise<Blob> => {
    const response = await call({ id: ++nextId, type: 'write', blob, tags });
    if (response.type !== 'write') throw new TagLibError('Unexpected TagLib response');
    return response.blob;
};
