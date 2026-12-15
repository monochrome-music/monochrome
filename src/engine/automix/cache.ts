import type { AnalysisSummary } from './wasm';
import { analysisCacheKey } from './core';

const DB_NAME = 'monochrome-segue';
const STORE = 'analysis';
const MAX_ENTRIES = 1500;
const MEMORY_ENTRIES = 8;

export interface CachedAnalysis {
    bytes: Uint8Array<ArrayBuffer>;
    summary: AnalysisSummary | null;
}

interface StoredAnalysis {
    key: string;
    bytes: ArrayBuffer;
    summary: AnalysisSummary | null;
    at: number;
}

const done = (tx: IDBTransaction) =>
    new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });

const result = <T>(req: IDBRequest<T>) =>
    new Promise<T>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });

export class AnalysisCache {
    private dbPromise: Promise<IDBDatabase> | null = null;
    private readonly memory = new Map<string, CachedAnalysis>();
    private writes = 0;

    constructor(
        private readonly dbName = DB_NAME,
        private readonly maxEntries = MAX_ENTRIES
    ) {}

    private open(): Promise<IDBDatabase> {
        if (this.dbPromise) return this.dbPromise;
        this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
            if (typeof indexedDB === 'undefined') {
                reject(new Error('indexedDB unavailable'));
                return;
            }
            const req = indexedDB.open(this.dbName, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE)) {
                    db.createObjectStore(STORE, { keyPath: 'key' }).createIndex('at', 'at');
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
            req.onblocked = () => reject(new Error('indexedDB blocked'));
        }).catch((error: unknown) => {
            this.dbPromise = null;
            throw error;
        });
        return this.dbPromise;
    }

    private remember(key: string, entry: CachedAnalysis) {
        this.memory.delete(key);
        this.memory.set(key, entry);
        while (this.memory.size > MEMORY_ENTRIES) {
            const oldest = this.memory.keys().next().value;
            if (oldest === undefined) break;
            this.memory.delete(oldest);
        }
    }

    async get(trackId: string, version: number): Promise<CachedAnalysis | null> {
        const key = analysisCacheKey(trackId, version);
        const hit = this.memory.get(key);
        if (hit) return hit;
        try {
            const db = await this.open();
            const entry = await result<StoredAnalysis | undefined>(
                db.transaction(STORE, 'readonly').objectStore(STORE).get(key)
            );
            if (!entry?.bytes) return null;
            const value = { bytes: new Uint8Array(entry.bytes), summary: entry.summary ?? null };
            this.remember(key, value);
            return value;
        } catch {
            return null;
        }
    }

    async put(trackId: string, version: number, bytes: Uint8Array, summary: AnalysisSummary | null): Promise<void> {
        const key = analysisCacheKey(trackId, version);
        const copy = new Uint8Array(bytes);
        this.remember(key, { bytes: copy, summary });
        try {
            const db = await this.open();
            const tx = db.transaction(STORE, 'readwrite');
            const stored: StoredAnalysis = { key, bytes: copy.buffer.slice(0), summary, at: Date.now() };
            tx.objectStore(STORE).put(stored);
            await done(tx);
            this.writes++;
            if (this.writes % 25 === 1) void this.prune();
        } catch {
            return;
        }
    }

    async prune(): Promise<void> {
        try {
            const db = await this.open();
            let excess = (await result(db.transaction(STORE, 'readonly').objectStore(STORE).count())) - this.maxEntries;
            if (excess <= 0) return;
            const tx = db.transaction(STORE, 'readwrite');
            const cursorReq = tx.objectStore(STORE).index('at').openCursor();
            cursorReq.onsuccess = () => {
                const cursor = cursorReq.result;
                if (!cursor || excess <= 0) return;
                cursor.delete();
                excess--;
                cursor.continue();
            };
            await done(tx);
        } catch {
            return;
        }
    }

    async count(): Promise<number> {
        try {
            const db = await this.open();
            return await result(db.transaction(STORE, 'readonly').objectStore(STORE).count());
        } catch {
            return 0;
        }
    }

    forgetMemory() {
        this.memory.clear();
    }
}

export const analysisCache = new AnalysisCache();
