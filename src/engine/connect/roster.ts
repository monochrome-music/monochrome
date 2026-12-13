import { optimisticPlaying } from './apply';
import type { ConnectAction, ConnectDevice, ConnectState, ServerMessage } from './types';

type RosterMessage = Extract<ServerMessage, { type: 'welcome' | 'state' | 'devices' }>;

export class ConnectRoster {
    devices: readonly ConnectDevice[] = [];
    active: string | null = null;
    remote: ConnectState | null = null;
    private remoteAt = 0;
    private skew = 0;

    constructor(readonly id: string) {}

    get isActive(): boolean {
        return this.active === this.id;
    }

    get remoteDevice(): ConnectDevice | null {
        if (!this.active || this.isActive) return null;
        return this.devices.find((device) => device.id === this.active) ?? null;
    }

    remotePosition(now = Date.now()): number {
        const remote = this.remote;
        if (!remote) return 0;
        const base = remote.position || 0;
        if (!remote.playing) return base;
        const since = remote.updatedAt ? now - this.skew - remote.updatedAt : now - this.remoteAt;
        return base + Math.max(0, since) / 1000;
    }

    protected syncClock(message: ServerMessage): void {
        if (typeof message.serverTime === 'number' && Number.isFinite(message.serverTime)) {
            this.skew = Date.now() - message.serverTime;
        }
    }

    protected applyRoster(message: RosterMessage): void {
        if (message.type === 'devices') {
            this.devices = message.devices ?? [];
            this.active = this.devices.find((device) => device.active)?.id ?? null;
            return;
        }
        if (message.devices) this.devices = message.devices;
        this.active = message.active || null;
        if (!this.isActive) {
            this.remote = message.state ?? null;
            this.remoteAt = Date.now();
        }
    }

    protected applyOptimistic(action: ConnectAction): boolean {
        const playing = this.remote ? optimisticPlaying(action, this.remote.playing) : null;
        if (!this.remote || playing === null) return false;
        this.remote = { ...this.remote, position: this.remotePosition(), playing, updatedAt: 0 };
        this.remoteAt = Date.now();
        return true;
    }

    protected clearRoster(): void {
        this.devices = [];
        this.active = null;
        this.remote = null;
    }
}
