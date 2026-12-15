import { fetchAlternate, fetchListen, type ListenResponse } from '@/engine/api/listen-source';
import type { ListenDescriptor, Quality } from '@/engine/types';

const HEADERS_TIMEOUT_MS = 90_000;
const ALTERNATE_TIMEOUT_MS = 15_000;

interface OpenOptions {
    signal?: AbortSignal | undefined;
    from?: number;
    failed?: string | null;
}

export const openListen = (
    id: string,
    quality: Quality,
    { signal, from = 0, failed = null }: OpenOptions = {}
): Promise<ListenResponse> => fetchListen(id, quality, { signal, from, failed, timeoutMs: HEADERS_TIMEOUT_MS });

export const openAlternate = (
    descriptor: ListenDescriptor,
    signal: AbortSignal | undefined
): Promise<Response | null> => fetchAlternate(descriptor, signal, ALTERNATE_TIMEOUT_MS).catch(() => null);
