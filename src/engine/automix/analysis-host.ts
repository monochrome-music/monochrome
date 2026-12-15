import { SegueWasm, type Analyzer, type AnalysisSummary, type WasmSource } from './wasm';

export type AnalysisRequest =
    | { type: 'init'; id: number; module?: WebAssembly.Module; bytes?: ArrayBuffer }
    | { type: 'analyze-begin'; id: number; sampleRate: number; channels: number; seconds?: number }
    | { type: 'analyze-chunk'; id: number; channels: Float32Array[] }
    | { type: 'analyze-end'; id: number }
    | { type: 'analyze-cancel'; id: number };

export type AnalysisReply =
    | { type: 'ready'; id: number; version: number }
    | { type: 'ok'; id: number }
    | { type: 'analysis'; id: number; bytes: Uint8Array<ArrayBuffer>; summary: AnalysisSummary | null }
    | { type: 'error'; id: number; message: string };

export type Post = (reply: AnalysisReply, transfer?: Transferable[]) => void;

export const createAnalysisHost = (post: Post) => {
    let wasmPromise: Promise<SegueWasm> | null = null;
    const jobs = new Map<number, Analyzer>();

    const getWasm = (source: WasmSource) => {
        if (!wasmPromise) {
            wasmPromise = SegueWasm.create(source).catch((error: unknown) => {
                wasmPromise = null;
                throw error;
            });
        }
        return wasmPromise;
    };

    const handle = async (msg: AnalysisRequest) => {
        const { id } = msg;
        if (msg.type === 'init') {
            const source = msg.module ?? msg.bytes;
            if (!source) throw new Error('missing segue module');
            const wasm = await getWasm(source);
            post({ type: 'ready', id, version: wasm.analysisVersion });
            return;
        }
        if (!wasmPromise) throw new Error('segue worker not initialised');
        const wasm = await wasmPromise;
        if (msg.type === 'analyze-begin') {
            jobs.set(id, wasm.createAnalyzer(msg.sampleRate, msg.channels, msg.seconds ?? 0));
            post({ type: 'ok', id });
            return;
        }
        if (msg.type === 'analyze-cancel') {
            jobs.get(id)?.free();
            jobs.delete(id);
            post({ type: 'ok', id });
            return;
        }
        const job = jobs.get(id);
        if (!job) throw new Error('unknown analysis job');
        if (msg.type === 'analyze-chunk') {
            job.push(msg.channels);
            post({ type: 'ok', id });
            return;
        }
        jobs.delete(id);
        const bytes = job.finish();
        if (!bytes) throw new Error('analysis failed');
        post({ type: 'analysis', id, bytes, summary: wasm.analysisJson(bytes) }, [bytes.buffer]);
    };

    return (msg: AnalysisRequest): Promise<void> =>
        handle(msg).catch((error: unknown) => {
            jobs.get(msg.id)?.free();
            jobs.delete(msg.id);
            post({ type: 'error', id: msg.id, message: String((error as Error)?.message ?? error) });
        });
};
