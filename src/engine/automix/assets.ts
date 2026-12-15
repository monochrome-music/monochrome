import wasmUrl from './segue.wasm?url';
import workletUrl from './engine.worklet.ts?worker&url';

export interface SegueAssets {
    bytes: ArrayBuffer;
    module: WebAssembly.Module;
}

let assets: Promise<SegueAssets> | null = null;

const absolute = (url: string) => new URL(url, self.location.href).href;

export const loadSegueAssets = (): Promise<SegueAssets> => {
    assets ??= (async () => {
        const response = await fetch(absolute(wasmUrl), { credentials: 'same-origin' });
        if (!response.ok) throw new Error(`segue wasm unavailable (${response.status})`);
        const bytes = await response.arrayBuffer();
        return { bytes, module: await WebAssembly.compile(bytes) };
    })().catch((error: unknown) => {
        assets = null;
        throw error;
    });
    return assets;
};

export const segueWorkletUrl = (): string => absolute(workletUrl);

export const createAnalysisWorker = (): Worker =>
    new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
