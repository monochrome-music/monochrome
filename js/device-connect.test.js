import { describe, it, expect, vi, beforeEach } from 'vitest';

const player = {
    currentTrack: null,
    queue: [],
    currentQueueIndex: 0,
    shuffleActive: false,
    repeatMode: 0,
    activeElement: null,
    setQueue: vi.fn(async function (q, i) {
        this.queue = q;
        this.currentQueueIndex = i;
        this.currentTrack = q[i];
    }),
    playTrackFromQueue: vi.fn(async function (t) {
        this.activeElement.currentTime = t;
        this.activeElement.paused = false;
    }),
    safePlay: vi.fn(async (el) => {
        el.paused = false;
    }),
    playNext: vi.fn(async () => {}),
    playPrev: vi.fn(async () => {}),
    seekTo: vi.fn(async () => {}),
    setVolume: vi.fn(),
    getCurrentQueue() {
        return this.queue;
    },
};

vi.mock('./player.js', () => ({ Player: { instance: player } }));
vi.mock('./accounts/auth.js', () => ({ authManager: { onAuthStateChanged: () => {} }, getAuthToken: () => null }));
vi.mock('./accounts/pocketbase.js', () => ({
    syncManager: { _minifyItem: (_t, x) => ({ id: x.id, title: x.title }) },
}));
vi.mock('./downloads.js', () => ({ showNotification: vi.fn() }));
vi.mock('./accounts/config.js', () => ({ AUTH_BASE_URL: 'https://api.example.test' }));

const { deviceConnect, defaultDeviceName } = await import('./device-connect.js');

function el() {
    return {
        paused: true,
        currentTime: 0,
        duration: 200,
        volume: 1,
        pause() {
            this.paused = true;
        },
    };
}

describe('device connect', () => {
    let sent;
    beforeEach(() => {
        sent = [];
        player.activeElement = el();
        player.queue = [];
        player.currentTrack = null;
        deviceConnect.ws = { readyState: WebSocket.OPEN, send: (s) => sent.push(JSON.parse(s)), close() {} };
        deviceConnect.devices = [
            { id: deviceConnect.id, name: 'Here', kind: 'computer' },
            { id: 'phone', name: 'Phone', kind: 'phone' },
        ];
        deviceConnect.active = null;
        deviceConnect.remote = null;
        deviceConnect.applying = false;
        vi.clearAllMocks();
    });

    it('names devices from the user agent', () => {
        const mac =
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
        expect(defaultDeviceName(mac)).toBe('Chrome on Mac');
        const ios =
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
        expect(defaultDeviceName(ios)).toBe('Safari on iPhone');
    });

    it('claims playback when starting locally', () => {
        player.currentTrack = { id: 1, title: 'A' };
        player.queue = [player.currentTrack];
        player.activeElement.paused = false;
        deviceConnect.report(true);
        expect(sent[0].type).toBe('state');
        expect(sent[0].payload.claim).toBe(true);
        expect(sent[0].payload.state.track).toEqual({ id: 1, title: 'A' });
        expect(sent[0].payload.state.playing).toBe(true);
        expect(deviceConnect.isActive).toBe(true);
    });

    it('stays quiet when another device is active', () => {
        player.currentTrack = { id: 1 };
        deviceConnect.active = 'phone';
        deviceConnect.report();
        expect(sent).toEqual([]);
    });

    it('pauses on release', async () => {
        deviceConnect.active = deviceConnect.id;
        player.activeElement.paused = false;
        await deviceConnect.release('phone');
        expect(player.activeElement.paused).toBe(true);
        expect(deviceConnect.active).toBe('phone');
    });

    it('takes over queue and position', async () => {
        const state = {
            track: { id: 2, title: 'B' },
            queue: [
                { id: 1, title: 'A', audioUrl: 'blob:x' },
                { id: 2, title: 'B' },
            ],
            index: 1,
            position: 42,
            playing: false,
        };
        await deviceConnect.takeover(state, true);
        expect(player.setQueue).toHaveBeenCalledWith([{ id: 1, title: 'A' }, state.queue[1]], 1);
        expect(player.playTrackFromQueue).toHaveBeenCalledWith(42);
        expect(deviceConnect.isActive).toBe(true);
    });

    it('runs remote commands', async () => {
        await deviceConnect.command('toggle');
        expect(player.safePlay).toHaveBeenCalled();
        await deviceConnect.command('next');
        expect(player.playNext).toHaveBeenCalled();
        await deviceConnect.command('volume', 3);
        expect(player.setVolume).toHaveBeenCalledWith(1);
    });

    it('routes controls to the active remote device', () => {
        deviceConnect.active = 'phone';
        deviceConnect.remote = { track: { id: 3 }, playing: true, position: 10, updatedAt: Date.now() };
        deviceConnect.remoteCommand('toggle');
        expect(sent[0]).toEqual({ type: 'command', payload: { target: 'phone', action: 'toggle' } });
        expect(deviceConnect.remote.playing).toBe(false);
    });

    it('transfers with a claim when nothing is active', () => {
        player.currentTrack = { id: 1 };
        player.queue = [player.currentTrack];
        deviceConnect.transfer('phone');
        expect(sent.map((m) => m.type)).toEqual(['state', 'transfer']);
        expect(sent[1].payload).toEqual({ to: 'phone', play: true });
    });
});
