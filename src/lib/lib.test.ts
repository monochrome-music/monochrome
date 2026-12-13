import { describe, expect, test } from 'vitest';
import { detectAudioFormat } from './audio-format';
import { toSeconds } from './duration';
import { buildErrorReportUrl } from './error-report';
import { formatTime } from './format';
import { normalizeQualityToken } from './quality';
import { formatPathTemplate, replaceTokens, sanitizeForFilename } from './template';
import { cleanString } from './text';
import { getTrackArtists, getTrackDiscNumber, getTrackTitle } from './track';
import { volumeCurve } from './volume';

const view = (bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);

describe('buildErrorReportUrl', () => {
    test('prefills a GitHub issue and redacts playback credentials', () => {
        const url = new URL(
            buildErrorReportUrl('Could not find Audio Source', {
                track: {
                    id: '12345',
                    title: 'Example Song',
                    artist: 'Example Artist',
                    album: 'Example Album',
                    isrc: 'GBTEST123456',
                },
                status: 502,
                response: {
                    error: 'upstream unavailable',
                    token: 'secret-token',
                    playbackUrl: 'https://example.test/audio?signature=secret',
                },
            })
        );
        const body = url.searchParams.get('body') ?? '';
        expect(url.hostname).toBe('github.com');
        expect(url.pathname).toBe('/monochrome-music/monochrome/issues/new');
        for (const text of ['Example Song', 'Example Artist', 'GBTEST123456', 'upstream unavailable', '[redacted]']) {
            expect(body).toContain(text);
        }
        expect(body).not.toContain('secret-token');
        expect(body).not.toContain('signature=secret');
    });
});

describe('toSeconds', () => {
    test('reads stored durations in any shape', () => {
        expect(toSeconds(215)).toBe(215);
        expect(toSeconds('PT3M35S')).toBe(215);
        expect(toSeconds('P1DT1H')).toBe(90000);
        expect(toSeconds('3:35')).toBe(215);
        expect(toSeconds('1:02:03')).toBe(3723);
        expect(toSeconds('215')).toBe(215);
    });

    test('treats junk as unknown', () => {
        expect(toSeconds('P')).toBe(0);
        expect(toSeconds('')).toBe(0);
        expect(toSeconds(-4)).toBe(0);
        expect(toSeconds(null)).toBe(0);
    });
});

describe('formatTime', () => {
    test('formats M:SS, H:MM:SS and NaN', () => {
        expect(formatTime(0)).toBe('0:00');
        expect(formatTime(5)).toBe('0:05');
        expect(formatTime(65)).toBe('1:05');
        expect(formatTime(3600)).toBe('1:00:00');
        expect(formatTime(3665)).toBe('1:01:05');
        expect(formatTime(NaN)).toBe('0:00');
    });
});

describe('filename templates', () => {
    test('sanitizeForFilename', () => {
        expect(sanitizeForFilename('a/b:c*d?e"f<g>h|i')).toBe('a_b_c_d_e_f_g_h_i');
        expect(sanitizeForFilename('  hello   world  ')).toBe('hello world');
        expect(sanitizeForFilename('')).toBe('Unknown');
        expect(sanitizeForFilename(null)).toBe('Unknown');
    });

    test('replaceTokens leaves unknown tokens', () => {
        expect(replaceTokens('{artist} - {title}', { artist: 'Artist', title: 'Title' })).toBe('Artist - Title');
        expect(replaceTokens('{artist} - {unknown}', { artist: 'Artist' })).toBe('Artist - {unknown}');
    });

    test('formatPathTemplate pads track numbers and strips dot segments', () => {
        const data = { artist: 'Artist', album: 'Album', trackNumber: 1, title: 'Title', discNumber: 1 };
        expect(formatPathTemplate('{artist}/{album}/{trackNumber} - {title}', data)).toBe('Artist/Album/01 - Title');
        expect(formatPathTemplate('{artist}/{title}/song', { artist: '..', title: '.' })).toBe('song');
    });
});

describe('detectAudioFormat', () => {
    test('detects containers by magic bytes', () => {
        expect(detectAudioFormat(view([0x66, 0x4c, 0x61, 0x43]))).toBe('flac');
        expect(detectAudioFormat(view([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70]))).toBe('mp4');
        expect(detectAudioFormat(view([0x49, 0x44, 0x33]))).toBe('mp3');
        expect(detectAudioFormat(view([0x4f, 0x67, 0x67, 0x53]))).toBe('ogg');
        expect(detectAudioFormat(view([0, 0, 0, 0]))).toBeNull();
    });
});

describe('quality', () => {
    test('normalizeQualityToken folds tiers', () => {
        expect(normalizeQualityToken('HIFI')).toBe('LOSSLESS');
        expect(normalizeQualityToken('SD_HIGH')).toBe('HIGH');
        expect(normalizeQualityToken('LD')).toBe('LOW');
        expect(normalizeQualityToken('HI_RES_LOSSLESS')).toBe('LOSSLESS');
        expect(normalizeQualityToken('DOLBY_ATMOS_AC4_LOW')).toBe('LOSSLESS');
        expect(normalizeQualityToken('UNKNOWN')).toBeNull();
    });
});

describe('track helpers', () => {
    test('getTrackTitle', () => {
        expect(getTrackTitle({ title: 'Song', version: 'Remix' })).toBe('Song (Remix)');
        expect(getTrackTitle({ title: 'Song' })).toBe('Song');
        expect(getTrackTitle({}, { fallback: 'No Title' })).toBe('No Title');
    });

    test('getTrackArtists', () => {
        expect(getTrackArtists({ artists: [{ name: 'A' }, { name: 'B' }] })).toBe('A, B');
        expect(getTrackArtists({})).toBe('Unknown Artist');
    });

    test('getTrackDiscNumber', () => {
        expect(getTrackDiscNumber({ discNumber: 2 })).toBe(2);
        expect(getTrackDiscNumber({ volumeNumber: 3 })).toBe(3);
        expect(getTrackDiscNumber({ mediaNumber: 4 })).toBe(4);
        expect(getTrackDiscNumber({ discNumber: 0 })).toBeNull();
        expect(getTrackDiscNumber({ discNumber: 'abc' })).toBeNull();
    });

    test('cleanString normalizes accents, punctuation and featuring tags', () => {
        expect(cleanString('Get Lucky (feat. Pharrell Williams)')).toBe('getlucky');
        expect(cleanString('HUMBLE. [Explicit]')).toBe('humble');
        expect(cleanString('Beyoncé')).toBe('beyonce');
        expect(cleanString('Daft Punk - One More Time (12" Mix)')).toBe('daftpunkonemoretime');
    });
});

describe('volume curve', () => {
    test('cubic when exponential, identity otherwise', () => {
        expect(volumeCurve(0.5, true)).toBeCloseTo(0.125);
        expect(volumeCurve(0.5, false)).toBe(0.5);
    });
});
