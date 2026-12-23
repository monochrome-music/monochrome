import { beforeEach, describe, expect, it } from 'vitest';
import { setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { StreamProbe, Track } from '@/engine/types';
import { presenceCard, showsQuality } from './presence';

const track = {
    id: 'x:1',
    title: 'Song',
    artist: { id: 'x:a', name: 'Artist' },
    artists: [{ id: 'x:a', name: 'Artist' }],
    album: { id: 'x:b', title: 'Album' },
    source: { type: 'catalog' },
} as unknown as Track;

const flac = { codec: 'flac', lossless: true, bitDepth: 24, sampleRateHz: 96000 } as StreamProbe;
const aac = { codec: 'aac', lossless: false, bitDepth: null, sampleRateHz: null } as StreamProbe;

describe('Discord card', () => {
    beforeEach(() => localStorage.clear());

    it('keeps the usual look by default', () => {
        expect(presenceCard(track, null)).toEqual({
            name: null,
            status: 0,
            details: 'Song',
            details_url: null,
            state: 'Artist',
            state_url: null,
            large_text: 'Album',
            large_url: null,
            badge: true,
            badge_url: null,
            progress: true,
            buttons: [{ label: 'Listen on Monochrome', url: 'https://monochrome.st/track/x:1' }],
        });
        expect(showsQuality()).toBe(false);
    });

    it('fills lines with audio details and leaves out what is unknown', () => {
        setSetting(SETTINGS.discordLine2, 'quality');
        setSetting(SETTINGS.discordLine3, 'bitDepth');
        expect(showsQuality()).toBe(true);
        expect(presenceCard(track, flac)).toMatchObject({ state: 'FLAC · 24-bit · 96 kHz', large_text: '24-bit' });
        expect(presenceCard(track, aac)).toMatchObject({ state: 'AAC', large_text: null });
        expect(presenceCard(track, null)).toMatchObject({ state: null, large_text: null });
    });

    it('points the status text at the line that shows it', () => {
        setSetting(SETTINGS.discordStatusText, 'title');
        expect(presenceCard(track, null)).toMatchObject({ status: 2, name: null });
        setSetting(SETTINGS.discordLine1, 'artist');
        setSetting(SETTINGS.discordLine2, 'title');
        expect(presenceCard(track, null)).toMatchObject({ status: 1, name: null });
        setSetting(SETTINGS.discordLine2, 'off');
        expect(presenceCard(track, null)).toMatchObject({ status: 0, name: 'Song', state: null });
    });

    it('uses a custom name only when there is one', () => {
        setSetting(SETTINGS.discordAppName, 'custom');
        expect(presenceCard(track, null).name).toBeNull();
        setSetting(SETTINGS.discordCustomName, ' Mine ');
        expect(presenceCard(track, null).name).toBe('Mine');
    });

    it('links lines and buttons, and never links a local file', () => {
        setSetting(SETTINGS.discordLinkLines, true);
        setSetting(SETTINGS.discordLinkCover, true);
        setSetting(SETTINGS.discordButton1, 'album');
        setSetting(SETTINGS.discordButton2, 'artist');
        expect(presenceCard(track, null)).toMatchObject({
            details_url: 'https://monochrome.st/track/x:1',
            state_url: 'https://monochrome.st/artist/x:a',
            large_url: 'https://monochrome.st/album/x:b',
            buttons: [
                { label: 'View album', url: 'https://monochrome.st/album/x:b' },
                { label: 'View artist', url: 'https://monochrome.st/artist/x:a' },
            ],
        });
        const local = { ...track, id: 'local-1', source: { type: 'local', audioUrl: '' } } as Track;
        expect(presenceCard(local, null)).toMatchObject({
            details_url: null,
            state_url: null,
            large_url: null,
            buttons: [],
        });
    });
});
