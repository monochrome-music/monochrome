import { i18n } from '@/i18n';
import { authSocketUrl } from '../accounts/config';
import type { ServerMessage } from './types';

const CONNECT_TIMEOUT_MS = 8000;
const REQUEST_TIMEOUT_MS = 10000;

export class PartyConnectionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PartyConnectionError';
    }
}

export const partySocketUrl = (base?: string): string => authSocketUrl('/api/parties/ws', base);

interface Pending {
    resolve: (message: ServerMessage) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
}

type Handler = (message: ServerMessage) => void;

export class PartySocket {
    private socket: WebSocket | null = null;
    private connecting: Promise<void> | null = null;
    private readonly pending = new Map<string, Pending>();
    private readonly handlers = new Set<Handler>();
    private requestId = 0;

    constructor(private readonly url = partySocketUrl()) {}

    onMessage(handler: Handler): () => void {
        this.handlers.add(handler);
        return () => this.handlers.delete(handler);
    }

    connect(): Promise<void> {
        if (this.socket?.readyState === WebSocket.OPEN) return Promise.resolve();
        this.connecting ??= this.open();
        return this.connecting;
    }

    async send(type: string, payload: object = {}): Promise<void> {
        (await this.ready()).send(JSON.stringify({ type, payload }));
    }

    async request(type: string, payload: object = {}): Promise<ServerMessage> {
        const socket = await this.ready();
        const requestId = `req_${++this.requestId}`;
        const response = new Promise<ServerMessage>((resolve, reject) => {
            const timeout = setTimeout(() => {
                this.pending.delete(requestId);
                reject(new PartyConnectionError(i18n.t('engine.party.errors.timeout')));
            }, REQUEST_TIMEOUT_MS);
            this.pending.set(requestId, { resolve, reject, timeout });
        });
        socket.send(JSON.stringify({ type, payload, requestId }));
        return response;
    }

    close(): void {
        const socket = this.socket;
        this.socket = null;
        this.connecting = null;
        if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
            socket.close();
        }
    }

    private async ready(): Promise<WebSocket> {
        await this.connect();
        if (this.socket?.readyState !== WebSocket.OPEN) {
            throw new PartyConnectionError(i18n.t('engine.party.errors.notOpen'));
        }
        return this.socket;
    }

    private open(): Promise<void> {
        return new Promise((resolve, reject) => {
            const socket = new WebSocket(this.url);
            this.socket = socket;
            let settled = false;
            const fail = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                this.connecting = null;
                this.socket = null;
                if (socket.readyState !== WebSocket.CLOSED) socket.close();
                reject(new PartyConnectionError(i18n.t('engine.party.errors.connect')));
            };
            const timer = setTimeout(fail, CONNECT_TIMEOUT_MS);
            socket.onopen = () => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                this.connecting = null;
                resolve();
            };
            socket.onerror = fail;
            socket.onclose = () => {
                if (!settled) return fail();
                this.connecting = null;
                this.rejectPending();
            };
            socket.onmessage = (event: MessageEvent<string>) => this.receive(event.data);
        });
    }

    private rejectPending(): void {
        for (const { reject, timeout } of this.pending.values()) {
            clearTimeout(timeout);
            reject(new PartyConnectionError(i18n.t('engine.party.errors.closed')));
        }
        this.pending.clear();
    }

    private receive(data: string): void {
        let message: ServerMessage;
        try {
            message = JSON.parse(data) as ServerMessage;
        } catch {
            return;
        }
        const pending = message.requestId ? this.pending.get(message.requestId) : undefined;
        if (pending && message.requestId) {
            clearTimeout(pending.timeout);
            this.pending.delete(message.requestId);
            if (message.type === 'error') {
                pending.reject(new PartyConnectionError(message.error || i18n.t('engine.party.errors.failed')));
            } else pending.resolve(message);
        }
        for (const handler of this.handlers) handler(message);
    }
}
