import { describe, expect, it, vi } from 'vitest';
import type { Track } from '../types';
import { encodeTrack } from '../storage/wire';
import { parseChatContent } from './chat';
import { createParty } from './session';
import type { PartySocket } from './socket';
import { partySocketUrl } from './socket';
import { syncGuestPlayback } from './sync';
import type { Party, PlaybackController, PlaybackEventSource, ServerMessage } from './types';

const track = (id: string): Track => ({
    kind: 'track',
    id,
    title: `Song ${id}`,
    version: null,
    duration: 200,
    explicit: false,
    isrc: null,
    artist: { id: 'a', name: 'Artist' },
    artists: [{ id: 'a', name: 'Artist' }],
    album: null,
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
});

const controller = (state: { track: Track | null; isPlaying: boolean; positionSec: number }) => ({
    getSnapshot: () => ({ ...state, queue: [] }),
    playQueue: vi.fn(async () => undefined),
    addToQueue: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(async () => undefined),
    seek: vi.fn(),
});

const party = (overrides: Partial<Party> = {}): Party => ({
    id: 'p',
    name: 'Party',
    hostName: null,
    currentTrack: track('1'),
    isPlaying: true,
    playbackTime: 10,
    playbackTimestamp: 1000,
    ...overrides,
});

describe('partySocketUrl', () => {
    it('maps the auth base url to the websocket endpoint, keeping a path prefix', () => {
        expect(partySocketUrl('https://api.monochrome.st')).toBe('wss://api.monochrome.st/api/parties/ws');
        expect(partySocketUrl('http://127.0.0.1:5310/__api')).toBe('ws://127.0.0.1:5310/__api/api/parties/ws');
    });
});

describe('syncGuestPlayback', () => {
    it('loads the host track when it differs and pauses if the host is paused', async () => {
        const c = controller({ track: track('2'), isPlaying: true, positionSec: 0 });
        await syncGuestPlayback(c, party({ isPlaying: false }), 1000);
        expect(c.playQueue).toHaveBeenCalledWith([expect.objectContaining({ id: '1' })], 0, 10);
        expect(c.pause).toHaveBeenCalled();
    });

    it('compensates latency and only seeks past the drift tolerance', async () => {
        const close = controller({ track: track('1'), isPlaying: true, positionSec: 11.5 });
        await syncGuestPlayback(close, party(), 2000);
        expect(close.seek).not.toHaveBeenCalled();
        const far = controller({ track: track('1'), isPlaying: false, positionSec: 0 });
        await syncGuestPlayback(far, party(), 3000);
        expect(far.resume).toHaveBeenCalled();
        expect(far.seek).toHaveBeenCalledWith(12);
    });

    it('pauses and aligns when the host is paused', async () => {
        const c = controller({ track: track('1'), isPlaying: true, positionSec: 9 });
        await syncGuestPlayback(c, party({ isPlaying: false }));
        expect(c.pause).toHaveBeenCalled();
        expect(c.seek).toHaveBeenCalledWith(10);
    });
});

describe('parseChatContent', () => {
    it('splits text and classifies links', () => {
        expect(parseChatContent('hi https://x.com/a.png and https://youtu.be/abcdefghijk')).toEqual([
            { kind: 'text', text: 'hi ' },
            { kind: 'image', url: 'https://x.com/a.png' },
            { kind: 'text', text: ' and ' },
            { kind: 'youtube', url: 'https://youtu.be/abcdefghijk', videoId: 'abcdefghijk' },
        ]);
    });
});

describe('PartySession', () => {
    const noop = () => () => undefined;
    const events: PlaybackEventSource = {
        onTrackStart: noop,
        onProgress: noop,
        onPause: noop,
        onResume: noop,
        onSeek: noop,
        onEnd: noop,
    };

    const fakeSocket = () => {
        let handler: (message: ServerMessage) => void = () => undefined;
        const socket = {
            sent: [] as [string, object | undefined][],
            request: vi.fn(async (): Promise<ServerMessage> => ({
                type: 'snapshot',
                requestId: 'req_1',
                memberId: 'm1',
                party: {
                    id: 'p1',
                    name: 'Mine',
                    current_track: null,
                    is_playing: false,
                    playback_time: 0,
                    playback_timestamp: 0,
                },
                members: [{ id: 'm1', name: 'Me', is_host: true }],
            })),
            send: vi.fn(async (type: string, payload?: object) => {
                socket.sent.push([type, payload]);
            }),
            onMessage: (h: (message: ServerMessage) => void) => {
                handler = h;
                return () => undefined;
            },
            close: vi.fn(),
            emit: (message: ServerMessage) => handler(message),
        };
        return socket;
    };

    it('hosts a party, applies server pushes, accepts requests and ends on leave', async () => {
        vi.useFakeTimers();
        const socket = fakeSocket();
        const c: PlaybackController = controller({ track: track('1'), isPlaying: true, positionSec: 3 });
        const onChange = vi.fn();
        const session = await createParty(
            { controller: c, events, userId: null, profile: { name: 'Me', avatar_url: '' } },
            'Mine',
            { onChange, onEnded: vi.fn() },
            socket as unknown as PartySocket
        );
        expect(session.snapshot.role).toBe('host');
        expect(session.snapshot.party.hostName).toBe('Me');
        expect(localStorage.getItem('party_host_token_p1')).toMatch(/^[0-9a-f]{48}$/);

        vi.advanceTimersByTime(2000);
        expect(socket.sent[0]?.[0]).toBe('playback');

        socket.emit({ type: 'message', message: { content: 'yo', sender_name: 'Bob', member_id: 'm2' } });
        expect(session.snapshot.messages).toEqual([
            { id: expect.any(String), content: 'yo', senderName: 'Bob', senderId: 'm2' },
        ]);

        socket.emit({ type: 'requests', requests: [{ id: 7, track: encodeTrack(track('9')), requested_by: 'Bob' }] });
        await session.acceptRequest('7');
        expect(c.addToQueue).toHaveBeenCalledWith(expect.objectContaining({ id: '9' }));
        expect(socket.sent.at(-1)).toEqual(['request:remove', { requestId: '7' }]);

        await session.leave();
        expect(socket.sent.at(-1)).toEqual(['leave', { end: true }]);
        expect(socket.close).toHaveBeenCalled();
        expect(localStorage.getItem('party_host_token_p1')).toBeNull();
        vi.useRealTimers();
    });
});
