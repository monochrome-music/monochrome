import { expect, test, describe, vi } from 'vitest';
import { formatQualityBadgeText, normalizeQualityToken, pickBestQuality } from '../audioQuality.js';
import { resolveImageUrl } from '../coverImages.js';
import { formatTime } from '../duration.js';
import { buildErrorReportUrl } from '../errorReport.js';
import { detectAudioFormat } from '../fileFormats.js';
import { formatPathTemplate, replaceTokens, sanitizeForFilename } from '../fileNames.js';
import { debounce } from '../scheduling.js';
import { formatCount } from '../text.js';
import { createQualityBadgeHTML } from '../trackMarkup.js';
import { getTrackArtists, getTrackDiscNumber, getTrackTitle } from '../trackMetadata.js';
import { waveformGenerator } from '../waveform.js';

vi.mock('../ModernSettings.js', () => ({
    modernSettings: {
        filenameTemplate: '{artist} - {album} - {trackNumber} - {title}',
    },
}));

vi.mock('../icons.js', () => ({
    SVG_ATMOS: () => '<svg>atmos</svg>',
}));

vi.mock('../storage.js', () => ({
    qualityBadgeSettings: { isEnabled: vi.fn(() => true) },
    coverArtSizeSettings: { getSize: vi.fn(() => '1280') },
    trackDateSettings: { useAlbumYear: vi.fn(() => false) },
}));

describe('Shared formatting', () => {
    describe('debounce', () => {
        test('can cancel a pending invocation', () => {
            vi.useFakeTimers();
            const callback = vi.fn();
            const debounced = debounce(callback, 200);

            debounced('query');
            debounced.cancel();
            vi.advanceTimersByTime(200);

            expect(callback).not.toHaveBeenCalled();
            vi.useRealTimers();
        });
    });

    describe('buildErrorReportUrl', () => {
        test('prefills a GitHub issue and redacts unified playback credentials', () => {
            const reportUrl = new URL(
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
            const body = reportUrl.searchParams.get('body');

            expect(reportUrl.hostname).toBe('github.com');
            expect(reportUrl.pathname).toBe('/monochrome-music/monochrome/issues/new');
            expect(body).toContain('Example Song');
            expect(body).toContain('Example Artist');
            expect(body).toContain('GBTEST123456');
            expect(body).toContain('upstream unavailable');
            expect(body).toContain('[redacted]');
            expect(body).not.toContain('secret-token');
            expect(body).not.toContain('signature=secret');
        });
    });

    describe('formatTime', () => {
        test('formats seconds into M:SS', () => {
            expect(formatTime(0)).toBe('0:00');
            expect(formatTime(5)).toBe('0:05');
            expect(formatTime(60)).toBe('1:00');
            expect(formatTime(65)).toBe('1:05');
        });

        test('formats seconds into H:MM:SS', () => {
            expect(formatTime(3600)).toBe('1:00:00');
            expect(formatTime(3665)).toBe('1:01:05');
        });

        test('handles NaN', () => {
            expect(formatTime(NaN)).toBe('0:00');
        });
    });

    describe('sanitizeForFilename', () => {
        test('replaces invalid characters with underscores', () => {
            expect(sanitizeForFilename('a/b:c*d?e"f<g>h|i')).toBe('a_b_c_d_e_f_g_h_i');
        });

        test('collapses multiple spaces and trims', () => {
            expect(sanitizeForFilename('  hello   world  ')).toBe('hello world');
        });

        test('returns "Unknown" for empty input', () => {
            expect(sanitizeForFilename('')).toBe('Unknown');
            expect(sanitizeForFilename(null)).toBe('Unknown');
        });
    });

    describe('replaceTokens', () => {
        test('replaces tokens in template', () => {
            const template = '{artist} - {title}';
            const tokens = { artist: 'Artist', title: 'Title' };
            expect(replaceTokens(template, tokens)).toBe('Artist - Title');
        });

        test('leaves unknown tokens as is', () => {
            const template = '{artist} - {unknown}';
            const tokens = { artist: 'Artist' };
            expect(replaceTokens(template, tokens)).toBe('Artist - {unknown}');
        });
    });

    describe('formatPathTemplate', () => {
        test('formats path correctly', () => {
            const data = {
                artist: 'Artist',
                album: 'Album',
                trackNumber: 1,
                title: 'Title',
                discNumber: 1,
            };
            const template = '{artist}/{album}/{trackNumber} - {title}';
            expect(formatPathTemplate(template, data)).toBe('Artist/Album/01 - Title');
        });

        test('strips . and .. segments', () => {
            const data = { artist: '..', title: '.' };
            const template = '{artist}/{title}/song';
            expect(formatPathTemplate(template, data)).toBe('song');
        });
    });

    describe('detectAudioFormat', () => {
        test('detects flac', () => {
            const view = new DataView(new Uint8Array([0x66, 0x4c, 0x61, 0x43]).buffer);
            expect(detectAudioFormat(view)).toBe('flac');
        });

        test('detects mp4', () => {
            const view = new DataView(new Uint8Array([0, 0, 0, 0, 0x66, 0x74, 0x79, 0x70]).buffer);
            expect(detectAudioFormat(view)).toBe('mp4');
        });

        test('detects mp3 (ID3)', () => {
            const view = new DataView(new Uint8Array([0x49, 0x44, 0x33]).buffer);
            expect(detectAudioFormat(view)).toBe('mp3');
        });

        test('detects ogg', () => {
            const view = new DataView(new Uint8Array([0x4f, 0x67, 0x67, 0x53]).buffer);
            expect(detectAudioFormat(view)).toBe('ogg');
        });

        test('returns null for unknown format', () => {
            const view = new DataView(new Uint8Array([0, 0, 0, 0]).buffer);
            expect(detectAudioFormat(view)).toBeNull();
        });
    });

    describe('normalizeQualityToken', () => {
        test('normalizes various quality strings', () => {
            expect(normalizeQualityToken('HIFI')).toBe('LOSSLESS');
            expect(normalizeQualityToken('SD_HIGH')).toBe('HIGH');
            expect(normalizeQualityToken('LD')).toBe('LOW');
        });

        test('folds legacy Hi-Res and Atmos tiers into LOSSLESS', () => {
            expect(normalizeQualityToken('HI_RES_LOSSLESS')).toBe('LOSSLESS');
            expect(normalizeQualityToken('MASTER')).toBe('LOSSLESS');
            expect(normalizeQualityToken('ATMOS')).toBe('LOSSLESS');
            expect(normalizeQualityToken('DOLBY_ATMOS_AC4_LOW')).toBe('LOSSLESS');
        });

        test('returns null for unknown quality', () => {
            expect(normalizeQualityToken('UNKNOWN')).toBeNull();
        });
    });

    describe('pickBestQuality', () => {
        test('picks the highest quality from list', () => {
            expect(pickBestQuality(['HIGH', 'LOSSLESS', 'LOW'])).toBe('LOSSLESS');
            expect(pickBestQuality(['LOW', 'HIGH'])).toBe('HIGH');
        });
    });

    describe('getTrackTitle', () => {
        test('returns title with version if present', () => {
            expect(getTrackTitle({ title: 'Song', version: 'Remix' })).toBe('Song (Remix)');
        });

        test('returns just title if no version', () => {
            expect(getTrackTitle({ title: 'Song' })).toBe('Song');
        });

        test('returns fallback if no title', () => {
            expect(getTrackTitle({}, { fallback: 'No Title' })).toBe('No Title');
        });
    });

    describe('getTrackArtists', () => {
        test('joins multiple artists', () => {
            const track = { artists: [{ name: 'A' }, { name: 'B' }] };
            expect(getTrackArtists(track)).toBe('A, B');
        });

        test('returns fallback if no artists', () => {
            expect(getTrackArtists({})).toBe('Unknown Artist');
        });
    });

    describe('getTrackDiscNumber', () => {
        test('extracts disc number from various properties', () => {
            expect(getTrackDiscNumber({ discNumber: 2 })).toBe(2);
            expect(getTrackDiscNumber({ volumeNumber: 3 })).toBe(3);
            expect(getTrackDiscNumber({ mediaNumber: 4 })).toBe(4);
        });

        test('returns null for invalid values', () => {
            expect(getTrackDiscNumber({ discNumber: 0 })).toBeNull();
            expect(getTrackDiscNumber({ discNumber: 'abc' })).toBeNull();
        });
    });

    describe('formatQualityBadgeText', () => {
        test('formats FLAC 16/44.1 and FLAC 24/192 with exact bit depth and sample rate', () => {
            expect(
                formatQualityBadgeText({ bitDepth: 16, sampleRateHz: 44100, codec: 'flac', quality: 'LOSSLESS' })
            ).toBe('FLAC 16/44.1');
            expect(
                formatQualityBadgeText({
                    bitDepth: 24,
                    sampleRateHz: 192000,
                    codec: 'flac',
                    quality: 'HI_RES_LOSSLESS',
                })
            ).toBe('HD 24/192');
            expect(
                formatQualityBadgeText({
                    bitDepth: 24,
                    sampleRateHz: 96000,
                    codec: 'flac',
                    quality: 'HI_RES_LOSSLESS',
                })
            ).toBe('HD 24/96');
            expect(
                formatQualityBadgeText({
                    bitDepth: 24,
                    sampleRateHz: 48000,
                    codec: 'flac',
                    quality: 'HI_RES_LOSSLESS',
                })
            ).toBe('HD 24/48');
            expect(
                formatQualityBadgeText({
                    bit_depth: 24,
                    sample_rate_hz: 96000,
                    codec: 'flac',
                    quality: 'HI_RES_LOSSLESS',
                })
            ).toBe('HD 24/96');
            expect(
                formatQualityBadgeText({
                    bitDepth: 16,
                    sampleRateHz: 44100,
                    codec: 'flac',
                    quality: 'HI_RES_LOSSLESS',
                })
            ).toBe('FLAC 16/44.1');
        });

        test('falls back to FLAC for lossless when bit depth/sample rate are missing', () => {
            expect(formatQualityBadgeText({ quality: 'LOSSLESS', codec: 'flac' })).toBe('FLAC');
            expect(formatQualityBadgeText(null, null, 'LOSSLESS')).toBe('FLAC');
        });

        test('formats lossy formats with bitrate', () => {
            expect(formatQualityBadgeText({ codec: 'mp3', bitrateKbps: 320 })).toBe('MP3 320k');
            expect(formatQualityBadgeText({ codec: 'aac', bitrateKbps: 96 })).toBe('AAC 96k');
            expect(formatQualityBadgeText({ codec: 'opus', bitrateKbps: 132 })).toBe('Opus 132k');
            expect(formatQualityBadgeText({ codec: 'opus', bitrateKbps: 138 })).toBe('Opus 138k');
        });
    });

    describe('createQualityBadgeHTML', () => {
        test('uses detailed live playback quality when it is available on the track', () => {
            const badge = createQualityBadgeHTML({
                audioQuality: 'HI_RES_LOSSLESS',
                playbackQualityInfo: {
                    codec: 'flac',
                    quality: 'HI_RES_LOSSLESS',
                    lossless: true,
                    bitDepth: 24,
                    sampleRateHz: 96000,
                },
            });

            expect(badge).toContain('HD 24/96');
            expect(badge).not.toContain('HD FLAC');
        });
    });

    describe('WaveformGenerator.getSilenceBoundaries', () => {
        test('correctly identifies trailing and leading silence when samples drop below threshold 5', () => {
            const samples = [0, 0, 25, 34, 74, 90, 80, 4, 2, 0, 0];
            const duration = 110;
            const bounds = waveformGenerator.getSilenceBoundaries(samples, duration, 5);
            expect(bounds.leadingSilenceSeconds).toBe(20);
            expect(bounds.trailingSilenceStartTime).toBe(70);
            expect(bounds.crossfadeStartTime).toBe(67);
            expect(bounds.crossfadeDurationSeconds).toBe(3);
            expect(bounds.hasTrailingSilence).toBe(true);
        });

        test('retains SoundCloud duration metadata for preloading the next track', async () => {
            const waveData = await waveformGenerator.loadWaveformData(
                {
                    duration_ms: 235520,
                    samples: [0, 0, 25, 34],
                },
                'next-waveform-duration-test'
            );

            expect(waveData.durationSeconds).toBe(235.52);
        });

        test('schedules a normal end-of-track crossfade even without trailing silence', () => {
            const bounds = waveformGenerator.getSilenceBoundaries([20, 30, 40, 30, 20], 100, 5);

            expect(bounds.hasTrailingSilence).toBe(false);
            expect(bounds.crossfadeStartTime).toBe(97);
            expect(bounds.crossfadeDurationSeconds).toBe(3);
        });
    });

    describe('WaveformGenerator.createMaskImageUrl', () => {
        test('keeps a non-empty PNG data URL for Safari CSS masks', () => {
            const dataUrl = `data:image/png;base64,${'a'.repeat(128)}`;
            const canvas = { toDataURL: vi.fn(() => dataUrl) };

            expect(waveformGenerator.createMaskImageUrl(canvas)).toBe(dataUrl);
            expect(canvas.toDataURL).toHaveBeenCalledWith('image/png');
        });

        test('rejects an empty canvas export', () => {
            const canvas = { toDataURL: vi.fn(() => 'data:,') };

            expect(waveformGenerator.createMaskImageUrl(canvas)).toBeNull();
        });
    });

    describe('WaveformGenerator.invertWaveformMaskAlpha', () => {
        test('turns SoundCloud transparent waveform pixels opaque and its background transparent', () => {
            const pixels = new Uint8ClampedArray([0, 0, 0, 0, 239, 239, 239, 255]);

            expect(Array.from(waveformGenerator.invertWaveformMaskAlpha(pixels))).toEqual([0, 0, 0, 255, 0, 0, 0, 0]);
        });
    });

    describe('formatCount', () => {
        test('uses the singular only for exactly one and groups thousands', () => {
            expect(formatCount(0, 'Track')).toBe('0 Tracks');
            expect(formatCount(1, 'Track')).toBe('1 Track');
            expect(formatCount(1234, 'Track')).toBe('1,234 Tracks');
        });
    });

    describe('resolveImageUrl', () => {
        test('expands a bare image UUID into a sized URL', () => {
            expect(resolveImageUrl('0a1b2c3d-1111-2222-3333-444455556666', '640')).toBe(
                'https://resources.tidal.com/images/0a1b2c3d/1111/2222/3333/444455556666/640x640.jpg'
            );
        });

        test('keeps complete URLs and returns null for references without a host', () => {
            expect(resolveImageUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg');
            expect(resolveImageUrl('12345')).toBeNull();
            expect(resolveImageUrl(undefined)).toBeNull();
        });
    });
});
