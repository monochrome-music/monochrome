import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Track } from '../types';
import { prepareListen } from './listen';

const track = (overrides: Partial<Track> = {}): Track => ({
    kind: 'track',
    id: '161881457080889344',
    title: 'Niciun Glonț Nu Doare Cât Dragostea',
    version: null,
    duration: 180,
    explicit: false,
    isrc: null,
    artist: { id: '1', name: 'Artist' },
    artists: [{ id: '1', name: 'Artist' }],
    album: {
        id: '2',
        title: 'Album',
        cover: null,
        releaseDate: null,
        label: 'KHK',
        copyright: '2021 KHK distributed by Global Records',
    },
    trackNumber: 1,
    discNumber: 1,
    unavailable: false,
    audioQuality: 'LOSSLESS',
    recordingId: null,
    copyrights: [],
    source: { type: 'catalog' },
    ...overrides,
});

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

describe('prepareListen', () => {
    test('refuses tracks from a blocked label without touching the network', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        await expect(prepareListen(track(), 'LOSSLESS')).rejects.toMatchObject({ code: 'CONTENT_BLOCKED' });
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
