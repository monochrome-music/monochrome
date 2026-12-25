import { isWebKitGtk } from './platform';

type Invoke = (cmd: string, args?: unknown) => Promise<unknown>;

const HELD = /\/held\/(\d+)$/;

const invoke =
    typeof window !== 'undefined'
        ? (window as { __TAURI_INTERNALS__?: { invoke?: Invoke } }).__TAURI_INTERNALS__?.invoke
        : undefined;

let base: Promise<string | null> | null = null;
let known: string | null = null;

const findBase = async (): Promise<string | null> => {
    if (!isWebKitGtk || !invoke) return null;
    try {
        const url = await invoke('media_base');
        if (typeof url !== 'string' || !(await fetch(`${url}ping`)).ok) return null;
        known = url;
        return url;
    } catch (error) {
        console.warn('[media] local server unavailable', error);
        return null;
    }
};

const mediaBase = () => (base ??= findBase());

export const hasMediaServer = async (): Promise<boolean> => !!(await mediaBase());

export const savedMediaUrl = async (name: string): Promise<string | null> => {
    const url = await mediaBase();
    return url && `${url}file/${name}`;
};

export const createMediaUrl = async (blob: Blob): Promise<string> => {
    const url = await mediaBase();
    if (!url) return URL.createObjectURL(blob);
    try {
        const id = Number(await invoke!('media_hold', new Uint8Array(await blob.arrayBuffer())));
        return `${url}held/${id}`;
    } catch (error) {
        console.warn('[media] could not hand over audio', error);
        return URL.createObjectURL(blob);
    }
};

export const isDeviceMediaUrl = (url: string): boolean =>
    url.startsWith('blob:') || (known !== null && url.startsWith(known));

export const releaseMediaUrl = (url: string): void => {
    if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
        return;
    }
    const id = known !== null && url.startsWith(known) ? HELD.exec(url)?.[1] : undefined;
    if (id) void invoke?.('media_drop', { id: Number(id) }).catch(() => undefined);
};
