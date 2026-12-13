import { commandArgument, takeoverQueue } from './apply';
import { ConnectLink, type LinkOptions } from './link';
import { ConnectRoster } from './roster';
import type { ConnectAction, ConnectPlayback, ConnectState, DeviceKind, ServerMessage } from './types';

const HEARTBEAT_MS = 10000;
const SETTLE_MS = 300;

interface ConnectOptions {
    id: string;
    kind: DeviceKind;
    name: () => string;
    token: () => string;
    playback: ConnectPlayback;
    url?: LinkOptions['url'];
    createSocket?: LinkOptions['createSocket'];
    onMoved?: (deviceName: string | null) => void;
}

export class ConnectClient extends ConnectRoster {
    private applying = false;
    private heartbeat: ReturnType<typeof setInterval> | undefined;
    private readonly listeners = new Set<() => void>();
    private readonly offPlayback: () => void;
    private readonly link: ConnectLink;

    constructor(private readonly options: ConnectOptions) {
        super(options.id);
        this.link = new ConnectLink(options, {
            onOpen: () => this.hello(),
            onMessage: (message) => this.receive(message),
            onReset: () => this.reset(),
            onDrop: () => this.emit(),
            onRetry: () => this.sync(),
        });
        this.offPlayback = options.playback.subscribe((event) => this.report(event === 'play' && !this.isActive));
    }

    get connected(): boolean {
        return this.link.isOpen && this.devices.length > 0;
    }

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    setWanted(wanted: boolean): void {
        this.link.wanted = wanted;
        this.sync();
    }

    sync(): void {
        if (this.link.wanted && !this.link.isOpen) this.link.open();
        if (!this.link.wanted && this.link.isOpen) this.link.close();
        this.emit();
    }

    rename(): void {
        this.link.send('rename', { name: this.options.name() });
    }

    dispose(): void {
        this.link.wanted = false;
        this.link.close();
        this.offPlayback();
        this.listeners.clear();
    }

    report(claim = false): void {
        if (!this.link.isOpen || this.applying) return;
        if (!claim && !this.isActive) return;
        const state = this.options.playback.snapshot();
        if (!state.track) return;
        this.link.send('state', { claim, state });
        if (claim && !this.isActive) {
            this.active = this.id;
            this.emit();
        }
    }

    transfer(to: string): void {
        if (to === this.id && this.isActive) return;
        if (!this.active) {
            if (to === this.id) return;
            this.link.send('state', { claim: true, state: this.options.playback.snapshot() });
        }
        this.link.send('transfer', { to, play: true });
    }

    remoteCommand(action: ConnectAction, value?: number): void {
        const target = this.remoteDevice;
        if (!target) return;
        this.link.send('command', { target: target.id, action, value });
        if (this.applyOptimistic(action)) this.emit();
    }

    receive(message: ServerMessage): void {
        this.syncClock(message);
        switch (message.type) {
            case 'welcome':
            case 'state':
                this.applyRoster(message);
                this.startHeartbeat();
                break;
            case 'devices':
                this.applyRoster(message);
                break;
            case 'release':
                void this.release(message.by);
                break;
            case 'takeover':
                void this.takeover(message.state ?? {}, message.play !== false);
                break;
            case 'command':
                void this.command(message.action, message.value);
                break;
            case 'error':
                if (message.error === 'unauthorized') this.link.close();
                break;
        }
        this.emit();
    }

    async release(by: string | undefined): Promise<void> {
        if (this.isActive) this.active = by || null;
        if (!this.options.playback.isPlaying()) return;
        await this.withApplying(() => this.options.playback.run('pause'));
        this.options.onMoved?.(this.devices.find((device) => device.id === by)?.name ?? null);
    }

    async takeover(state: Partial<ConnectState>, play: boolean): Promise<void> {
        this.active = this.id;
        this.remote = null;
        this.emit();
        const track = state.track;
        if (!track) return;
        await this.withApplying(async () => {
            const { queue, index } = takeoverQueue(state, track);
            await this.options.playback.load(queue, index, state.position || 0, play);
        });
    }

    async command(action: ConnectAction, value?: unknown): Promise<void> {
        const argument = commandArgument(action, value);
        if (argument.skip) return;
        const { value: amount } = argument;
        await this.withApplying(() =>
            amount === undefined ? this.options.playback.run(action) : this.options.playback.run(action, amount)
        );
    }

    private async withApplying(task: () => Promise<void>): Promise<void> {
        this.applying = true;
        try {
            await task();
        } catch {
            return;
        } finally {
            setTimeout(() => {
                this.applying = false;
                this.report();
            }, SETTLE_MS);
        }
    }

    private hello(): void {
        const token = this.options.token();
        if (token) this.link.send('auth', { token });
        this.link.send('hello', { deviceId: this.id, name: this.options.name(), kind: this.options.kind });
    }

    private reset(): void {
        clearInterval(this.heartbeat);
        this.clearRoster();
    }

    private startHeartbeat(): void {
        clearInterval(this.heartbeat);
        this.heartbeat = setInterval(() => {
            if (this.isActive && this.options.playback.isPlaying()) this.report();
        }, HEARTBEAT_MS);
    }

    private emit(): void {
        for (const listener of this.listeners) listener();
    }
}
