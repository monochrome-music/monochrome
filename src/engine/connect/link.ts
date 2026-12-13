import { authSocketUrl } from '../accounts/config';
import type { ConnectSocket, ServerMessage } from './types';

const MAX_BACKOFF_MS = 30000;
const BACKOFF_JITTER_MS = 500;
const SOCKET_OPEN = 1;

export const connectSocketUrl = (base?: string): string => authSocketUrl('/api/connect/ws', base);

export interface LinkOptions {
    url?: (() => string) | undefined;
    createSocket?: ((url: string) => ConnectSocket) | undefined;
}

interface LinkHandlers {
    onOpen: () => void;
    onMessage: (message: ServerMessage) => void;
    onReset: () => void;
    onDrop: () => void;
    onRetry: () => void;
}

export class ConnectLink {
    wanted = false;
    private socket: ConnectSocket | null = null;
    private retry = 0;
    private retryTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(
        private readonly options: LinkOptions,
        private readonly handlers: LinkHandlers
    ) {}

    get isOpen(): boolean {
        return !!this.socket;
    }

    open(): void {
        clearTimeout(this.retryTimer);
        let socket: ConnectSocket;
        try {
            const url = (this.options.url ?? connectSocketUrl)();
            socket = this.options.createSocket?.(url) ?? new WebSocket(url);
        } catch {
            this.schedule();
            return;
        }
        this.socket = socket;
        socket.onopen = () => {
            this.retry = 0;
            this.handlers.onOpen();
        };
        socket.onmessage = (event) => {
            if (typeof event.data !== 'string') return;
            try {
                this.handlers.onMessage(JSON.parse(event.data) as ServerMessage);
            } catch {
                return;
            }
        };
        socket.onclose = () => {
            if (this.socket !== socket) return;
            this.reset();
            this.handlers.onDrop();
            this.schedule();
        };
    }

    close(): void {
        clearTimeout(this.retryTimer);
        const socket = this.socket;
        this.reset();
        try {
            socket?.close();
        } catch {
            return;
        }
    }

    send(type: string, payload: object): void {
        if (this.socket?.readyState === SOCKET_OPEN) this.socket.send(JSON.stringify({ type, payload }));
    }

    private reset(): void {
        this.socket = null;
        this.handlers.onReset();
    }

    private schedule(): void {
        if (!this.wanted) return;
        clearTimeout(this.retryTimer);
        const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** this.retry++) + Math.random() * BACKOFF_JITTER_MS;
        this.retryTimer = setTimeout(() => this.handlers.onRetry(), delay);
    }
}
