import { createChannel, enqueue, invoke, isNativeAudioHost, op } from './bridge';
import {
    dispatchDeckEvent,
    dispatchPositions,
    isNativeElement,
    nativizeElement,
    prefersWeb,
    restoreElement,
    setPreferWeb,
    setShimHooks,
    type DeckEvent,
    type DeckPosition,
} from './element';

const dataUrl = (blob: Blob | undefined): Promise<string | null> =>
    new Promise((resolve) => {
        if (!blob) return resolve(null);
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
    });

export interface DeviceStatus {
    mode: 'exclusive' | 'shared';
    sampleRate?: number;
    channels?: number;
    format?: string;
    bits?: number;
    srcRate?: number | null;
    srcBits?: number | null;
    lossless?: boolean | null;
    resampled?: boolean;
    bitPerfect?: boolean;
    hwVolume?: boolean;
    softVolume?: boolean;
    device?: string;
    exclusive?: boolean;
    reason?: string | null;
    detail?: string | null;
}

export interface OutputStatus {
    supported: boolean;
    failed: boolean;
    enabled: boolean;
    pending: boolean;
    web: boolean;
    exclusive: boolean;
    device: DeviceStatus | null;
    error: string | null;
}

export interface NativeMediaInfo {
    title: string;
    artist: string;
    album: string;
    artwork: string | null;
}

type MediaHandler = (details: MediaSessionActionDetails) => void;

interface NativeMessage {
    type?: string;
    decks?: DeckPosition[];
    mode?: string;
    error?: string;
    action?: string;
    seekOffset?: number;
    seekTime?: number;
}

const MEDIA_ACTIONS = new Set<string>([
    'play',
    'pause',
    'stop',
    'nexttrack',
    'previoustrack',
    'seekbackward',
    'seekforward',
    'seekto',
]);

class NativeOutput {
    private elements: readonly HTMLMediaElement[] = [];
    private active: () => HTMLMediaElement | null = () => null;
    private initialized: Promise<boolean> | null = null;
    private enabled = false;
    private pending = false;
    private device: DeviceStatus | null = null;
    private error: string | null = null;
    private failed = false;
    private snapshot: OutputStatus | null = null;
    private readonly listeners = new Set<() => void>();
    private readonly mediaHandlers = new Map<string, MediaHandler>();
    private media: NativeMediaInfo | null = null;
    private mediaArtwork: Blob | undefined;
    private mediaPlaying = false;
    private mediaPosition: { duration: number; position: number; rate: number; at: number } | null = null;
    private mediaTimer: ReturnType<typeof setTimeout> | undefined;
    readonly supported = isNativeAudioHost();

    constructor() {
        setShimHooks({
            onPlay: (deck) => void op({ cmd: 'main', deck }),
            onChange: () => this.notify(),
        });
    }

    attach(elements: readonly HTMLMediaElement[], active: () => HTMLMediaElement): void {
        this.elements = elements;
        this.active = active;
    }

    get isEnabled(): boolean {
        return this.enabled;
    }

    owns(element: HTMLMediaElement | null | undefined): boolean {
        return this.enabled && !!element && isNativeElement(element);
    }

    get engaged(): boolean {
        return this.owns(this.active()) && !prefersWeb();
    }

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    getStatus(): OutputStatus {
        if (this.snapshot) return this.snapshot;
        const web = this.enabled && !this.engaged;
        const exclusive = this.enabled && !web && !this.pending && this.device?.mode === 'exclusive';
        this.snapshot = {
            supported: this.supported,
            failed: this.failed,
            enabled: this.enabled,
            pending: this.enabled && this.pending,
            web,
            exclusive,
            device: this.enabled ? this.device : null,
            error: this.enabled ? this.error : null,
        };
        return this.snapshot;
    }

    notify(): void {
        this.snapshot = null;
        for (const listener of this.listeners) listener();
    }

    ready(): Promise<boolean> {
        if (!this.supported) return Promise.resolve(false);
        this.initialized ??= enqueue(async () => {
            const channel = createChannel((message) => this.onMessage(message));
            await invoke('audio_init', { channel });
            this.failed = false;
            return true;
        }).catch((error: unknown) => {
            console.warn('[native-audio] init failed, using web playback:', error);
            this.initialized = null;
            this.failed = true;
            this.notify();
            return false;
        });
        return this.initialized;
    }

    enable(): void {
        if (this.enabled || this.failed) return;
        setPreferWeb(false);
        this.elements.forEach((element, deck) => nativizeElement(element, deck));
        this.enabled = true;
        this.pending = true;
        this.device = null;
        this.error = null;
        this.notify();
        this.sendMetadata();
        this.sendPlayback();
        void invoke<boolean>('audio_exclusive', { enabled: true })
            .catch((error: unknown) => {
                console.warn('[native-audio] exclusive mode:', error);
                return false;
            })
            .then((accepted) => {
                if (accepted || !this.enabled) return;
                this.pending = false;
                this.notify();
            });
    }

    disable(): void {
        if (!this.enabled) return;
        this.enabled = false;
        this.pending = false;
        this.device = null;
        this.error = null;
        for (const element of this.elements) restoreElement(element);
        void invoke('audio_exclusive', { enabled: false }).catch(() => undefined);
        void invoke('media_playback', { state: 'stopped', position: null }).catch(() => undefined);
        this.notify();
    }

    setMediaHandler(action: string, handler: MediaHandler | null): void {
        if (handler) this.mediaHandlers.set(action, handler);
        else this.mediaHandlers.delete(action);
    }

    setMediaInfo(info: NativeMediaInfo | null, artwork?: Blob): void {
        this.media = info;
        this.mediaArtwork = artwork;
        if (info) this.sendMetadata();
    }

    setMediaPlaying(playing: boolean): void {
        if (this.mediaPosition) {
            this.mediaPosition.position = this.currentMediaPosition() ?? this.mediaPosition.position;
            this.mediaPosition.at = performance.now();
        }
        this.mediaPlaying = playing;
        this.sendPlayback();
    }

    setMediaPosition(duration: number, position: number, rate: number): void {
        const changed = this.mediaPosition?.duration !== duration;
        this.mediaPosition = { duration, position, rate, at: performance.now() };
        if (changed) this.sendMetadata();
        this.sendPlayback();
    }

    private currentMediaPosition(): number | null {
        const state = this.mediaPosition;
        if (!state) return null;
        let position = state.position;
        if (this.mediaPlaying) position += ((performance.now() - state.at) / 1000) * (state.rate || 1);
        if (Number.isFinite(state.duration)) position = Math.min(position, state.duration);
        return Math.max(0, position);
    }

    private sendMetadata(): void {
        if (!this.enabled) return;
        clearTimeout(this.mediaTimer);
        this.mediaTimer = setTimeout(() => {
            const info = this.media;
            if (!info?.title || !this.enabled) return;
            void dataUrl(this.mediaArtwork)
                .then((artworkData) => {
                    if (info !== this.media || !this.enabled) return;
                    const duration = this.mediaPosition?.duration;
                    return invoke('media_metadata', {
                        ...info,
                        artworkData,
                        duration: duration !== undefined && Number.isFinite(duration) && duration > 0 ? duration : null,
                    });
                })
                .catch(() => undefined);
        }, 40);
    }

    private sendPlayback(): void {
        if (!this.enabled) return;
        void invoke('media_playback', {
            state: this.mediaPlaying ? 'playing' : 'paused',
            position: this.currentMediaPosition(),
        }).catch(() => undefined);
    }

    private onMedia(message: NativeMessage): void {
        if (!this.enabled) return;
        let action = message.action ?? '';
        if (action === 'toggle') action = this.mediaPlaying ? 'pause' : 'play';
        if (!MEDIA_ACTIONS.has(action)) return;
        const handler = this.mediaHandlers.get(action);
        if (!handler) return;
        const details = { action } as MediaSessionActionDetails;
        if (typeof message.seekOffset === 'number') details.seekOffset = message.seekOffset;
        if (typeof message.seekTime === 'number') details.seekTime = message.seekTime;
        try {
            handler(details);
        } catch (error) {
            console.warn('[native-audio] media handler failed:', error);
        }
    }

    private onMessage(raw: unknown): void {
        if (!raw || typeof raw !== 'object') return;
        const message = raw as NativeMessage;
        switch (message.type) {
            case 'pos':
                dispatchPositions(message.decks ?? []);
                return;
            case 'media':
                this.onMedia(message);
                return;
            case 'rate':
                return;
            case 'device':
                if (message.error) {
                    console.warn('[native-audio] output:', message.error);
                    this.error = message.error;
                    this.notify();
                }
                if (message.mode === 'exclusive' || message.mode === 'shared') {
                    if (message.mode === 'exclusive' || (raw as DeviceStatus).exclusive !== false) this.pending = false;
                    this.device = raw as DeviceStatus;
                    this.error = null;
                    this.notify();
                }
                return;
            default:
                dispatchDeckEvent(raw as DeckEvent);
        }
    }
}

export const nativeOutput = new NativeOutput();
