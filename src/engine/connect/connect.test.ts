import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredTrack } from '../storage/stored';
import { ConnectClient } from './client';
import { connectSocketUrl } from './link';
import { defaultDeviceName } from './device';
import type { ConnectPlayback, ConnectSocket, ConnectState, PlaybackEvent } from './types';

const SELF = 'web_self';

const state = (track: StoredTrack | null, playing = false): ConnectState => ({
    track,
    queue: track ? [track] : [],
    index: 0,
    position: 0,
    duration: 200,
    playing,
    volume: 1,
    shuffle: false,
    repeat: 0,
});

const setup = () => {
    let current = state(null);
    let emitPlayback: (event: PlaybackEvent) => void = () => undefined;
    const playback = {
        snapshot: () => current,
        isPlaying: () => current.playing,
        subscribe: (listener: (event: PlaybackEvent) => void) => {
            emitPlayback = listener;
            return () => undefined;
        },
        load: vi.fn(async () => undefined),
        run: vi.fn(async () => undefined),
    } satisfies ConnectPlayback;
    const sent: { type: string; payload: Record<string, unknown> }[] = [];
    const socket = {
        readyState: 1,
        send: (data: string) => sent.push(JSON.parse(data)),
        close: () => undefined,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
    } as unknown as ConnectSocket;
    const onMoved = vi.fn();
    const client = new ConnectClient({
        id: SELF,
        kind: 'computer',
        name: () => 'Here',
        token: () => 'tok',
        playback,
        url: () => 'wss://api.example.test/api/connect/ws',
        createSocket: () => socket,
        onMoved,
    });
    client.setWanted(true);
    client.receive({
        type: 'devices',
        devices: [
            { id: SELF, name: 'Here', kind: 'computer' },
            { id: 'phone', name: 'Phone', kind: 'phone' },
        ],
    });
    return {
        client,
        playback,
        socket,
        sent,
        onMoved,
        setState: (next: ConnectState) => (current = next),
        emitPlayback: (event: PlaybackEvent) => emitPlayback(event),
    };
};

describe('device connect', () => {
    let env: ReturnType<typeof setup>;
    beforeEach(() => {
        env = setup();
    });

    it('names devices from the user agent', () => {
        const mac =
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
        expect(defaultDeviceName(mac)).toBe('Chrome on Mac');
        const ios =
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
        expect(defaultDeviceName(ios)).toBe('Safari on iPhone');
    });

    it('builds the socket url from the auth base', () => {
        expect(connectSocketUrl('https://api.example.test')).toBe('wss://api.example.test/api/connect/ws');
        expect(connectSocketUrl('http://localhost:8080/')).toBe('ws://localhost:8080/api/connect/ws');
    });

    it('authenticates and says hello on open', () => {
        env.socket.onopen?.call(env.socket as WebSocket, new Event('open'));
        expect(env.sent.map((m) => m.type)).toEqual(['auth', 'hello']);
        expect(env.sent[1]?.payload).toEqual({ deviceId: SELF, name: 'Here', kind: 'computer' });
    });

    it('claims playback when starting locally', () => {
        env.setState(state({ id: 1, title: 'A' }, true));
        env.emitPlayback('play');
        expect(env.sent[0]?.type).toBe('state');
        expect(env.sent[0]?.payload.claim).toBe(true);
        expect(env.sent[0]?.payload.state).toMatchObject({ track: { id: 1, title: 'A' }, playing: true });
        expect(env.client.isActive).toBe(true);
    });

    it('stays quiet when another device is active', () => {
        env.setState(state({ id: 1 }));
        env.client.active = 'phone';
        env.client.report();
        expect(env.sent).toEqual([]);
    });

    it('pauses on release', async () => {
        env.client.active = SELF;
        env.setState(state({ id: 1 }, true));
        await env.client.release('phone');
        expect(env.playback.run).toHaveBeenCalledWith('pause');
        expect(env.client.active).toBe('phone');
        expect(env.onMoved).toHaveBeenCalledWith('Phone');
    });

    it('takes over queue and position', async () => {
        const takeover = {
            track: { id: 2, title: 'B' },
            queue: [
                { id: 1, title: 'A', audioUrl: 'blob:x' },
                { id: 2, title: 'B' },
            ],
            index: 1,
            position: 42,
            playing: false,
        };
        await env.client.takeover(takeover, true);
        expect(env.playback.load).toHaveBeenCalledWith([{ id: 1, title: 'A' }, takeover.queue[1]], 1, 42, true);
        expect(env.client.isActive).toBe(true);
    });

    it('puts the current track first when it is missing from the queue', async () => {
        await env.client.takeover({ track: { id: 9 }, queue: [{ id: 1 }], index: 0 }, false);
        expect(env.playback.load).toHaveBeenCalledWith([{ id: 9 }, { id: 1 }], 0, 0, false);
    });

    it('runs remote commands', async () => {
        await env.client.command('toggle');
        expect(env.playback.run).toHaveBeenCalledWith('toggle');
        await env.client.command('next');
        expect(env.playback.run).toHaveBeenCalledWith('next');
        await env.client.command('volume', 3);
        expect(env.playback.run).toHaveBeenCalledWith('volume', 1);
    });

    it('routes controls to the active remote device', () => {
        env.client.active = 'phone';
        env.client.remote = { ...state({ id: 3 }, true), position: 10, updatedAt: Date.now() };
        env.client.remoteCommand('toggle');
        expect(env.sent[0]).toEqual({ type: 'command', payload: { target: 'phone', action: 'toggle' } });
        expect(env.client.remote.playing).toBe(false);
    });

    it('transfers with a claim when nothing is active', () => {
        env.setState(state({ id: 1 }));
        env.client.transfer('phone');
        expect(env.sent.map((m) => m.type)).toEqual(['state', 'transfer']);
        expect(env.sent[1]?.payload).toEqual({ to: 'phone', play: true });
    });

    it('tracks the remote state from the server', () => {
        env.client.receive({ type: 'state', active: 'phone', state: state({ id: 4 }, true), serverTime: Date.now() });
        expect(env.client.remoteDevice?.name).toBe('Phone');
        expect(env.client.remote?.track).toEqual({ id: 4 });
    });
});
