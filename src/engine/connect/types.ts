import type { StoredTrack } from '../storage/stored';

export type DeviceKind = 'phone' | 'tablet' | 'computer';

export interface ConnectDevice {
    id: string;
    name: string;
    kind?: DeviceKind;
    active?: boolean;
}

export interface ConnectState {
    track: StoredTrack | null;
    queue: StoredTrack[];
    index: number;
    position: number;
    duration: number;
    playing: boolean;
    volume: number;
    shuffle: boolean;
    repeat: number;
    updatedAt?: number;
}

export type ConnectAction = 'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'seek' | 'volume';

export type ServerMessage = { serverTime?: number } & (
    | { type: 'welcome' | 'state'; active?: string | null; state?: ConnectState | null; devices?: ConnectDevice[] }
    | { type: 'devices'; devices?: ConnectDevice[] }
    | { type: 'release'; by?: string }
    | { type: 'takeover'; state?: Partial<ConnectState>; play?: boolean }
    | { type: 'command'; action: ConnectAction; value?: unknown }
    | { type: 'error'; error?: string }
    | { type: 'auth' }
);

export type PlaybackEvent = 'play' | 'update';

export interface ConnectPlayback {
    snapshot(): ConnectState;
    isPlaying(): boolean;
    subscribe(listener: (event: PlaybackEvent) => void): () => void;
    load(queue: StoredTrack[], index: number, position: number, play: boolean): Promise<void>;
    run(action: ConnectAction, value?: number): Promise<void>;
}

export type ConnectSocket = Pick<
    WebSocket,
    'readyState' | 'onopen' | 'onmessage' | 'onclose' | 'onerror' | 'send' | 'close'
>;
