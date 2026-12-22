import { beforeEach, describe, expect, test } from 'vitest';
import type { Artist } from '../types';
import { addRecent, clearRecents, getRecents } from './recent';
import { getSetting, resetSetting, setSetting } from './settings';
import { applySettings, exportSettings } from './settings-backup';
import { SETTINGS } from './settings-schema';

const artist = (id: number): Artist => ({
    kind: 'artist',
    id: String(id),
    name: `Artist ${id}`,
    picture: null,
    banner: null,
    biography: null,
    genres: [],
});

beforeEach(() => localStorage.clear());

describe('settings backups', () => {
    const privateKeys = [
        'monochrome-auth-token',
        'monochrome-auth-url',
        'monochrome-pocketbase-url',
        'monochrome-reset-pending',
        'monochrome-future-key',
        SETTINGS.analytics.key,
        SETTINGS.devModeUrl.key,
        SETTINGS.playbackQueue.key,
        SETTINGS.lastfmCustomApiSecret.key,
        SETTINGS.lastfmCustomApiKey.key,
        SETTINGS.listenbrainzToken.key,
        SETTINGS.listenbrainzCustomUrl.key,
        SETTINGS.malojaToken.key,
        SETTINGS.malojaCustomUrl.key,
    ];

    test('only transfers portable settings, even from an old full backup', () => {
        for (const key of privateKeys) localStorage.setItem(key, 'local');
        setSetting(SETTINGS.theme, 'dark');
        setSetting(SETTINGS.gaplessPlayback, false);
        const backup = exportSettings();
        expect(backup).toEqual({ 'monochrome-theme': 'dark', 'gapless-playback-enabled': 'false' });
        resetSetting(SETTINGS.theme);
        resetSetting(SETTINGS.gaplessPlayback);
        const legacy = Object.fromEntries(privateKeys.map((key) => [key, 'other']));
        expect(applySettings({ ...legacy, ...backup })).toBe(2);
        expect(getSetting(SETTINGS.theme)).toBe('dark');
        expect(getSetting(SETTINGS.gaplessPlayback)).toBe(false);
        for (const key of privateKeys) expect(localStorage.getItem(key)).toBe('local');
    });

    test('rejects invalid preferences and accepts typed values', () => {
        expect(applySettings({ 'monochrome-theme': 'unknown', 'gapless-playback-enabled': 'invalid' })).toBe(0);
        expect(applySettings({ volume: 0.25, 'gapless-playback-enabled': false })).toBe(2);
        expect(getSetting(SETTINGS.volume)).toBe(0.25);
    });
});

describe('recent activity', () => {
    test('starts empty', () => {
        expect(getRecents()).toEqual({ artists: [], albums: [], playlists: [], mixes: [] });
    });

    test('keeps the ten newest entries', () => {
        for (let i = 0; i < 15; i++) addRecent('artists', artist(i));
        const { artists } = getRecents();
        expect(artists).toHaveLength(10);
        expect(artists[0]?.id).toBe('14');
    });

    test('clears', () => {
        addRecent('artists', artist(1));
        clearRecents();
        expect(getRecents().artists).toEqual([]);
    });
});

describe('settings', () => {
    test('last.fm enabled state', () => {
        setSetting(SETTINGS.lastfm, true);
        expect(getSetting(SETTINGS.lastfm)).toBe(true);
        setSetting(SETTINGS.lastfm, false);
        expect(getSetting(SETTINGS.lastfm)).toBe(false);
    });

    test('obfuscates custom last.fm credentials', () => {
        setSetting(SETTINGS.lastfmCustomApiKey, 'my-key');
        expect(localStorage.getItem('lastfm-custom-api-key')).not.toBe('my-key');
        expect(getSetting(SETTINGS.lastfmCustomApiKey)).toBe('my-key');
    });

    test('now playing mode', () => {
        expect(getSetting(SETTINGS.nowPlayingMode)).toBe('cover');
        setSetting(SETTINGS.nowPlayingMode, 'visualizer');
        expect(getSetting(SETTINGS.nowPlayingMode)).toBe('visualizer');
    });

    test('gapless defaults on', () => {
        expect(getSetting(SETTINGS.gaplessPlayback)).toBe(true);
        setSetting(SETTINGS.gaplessPlayback, false);
        expect(getSetting(SETTINGS.gaplessPlayback)).toBe(false);
    });

    test('silence removal on and crossfade off by default', () => {
        expect(getSetting(SETTINGS.silenceRemoval)).toBe(true);
        expect(getSetting(SETTINGS.crossfade)).toBe(false);
    });

    test('migrates the former combined toggle to both controls', () => {
        localStorage.setItem('smart-silence-skip-enabled', 'true');
        expect(getSetting(SETTINGS.silenceRemoval)).toBe(true);
        expect(getSetting(SETTINGS.crossfade)).toBe(true);
    });

    test('clamps crossfade duration', () => {
        setSetting(SETTINGS.crossfadeDuration, 8);
        expect(getSetting(SETTINGS.crossfadeDuration)).toBe(8);
        setSetting(SETTINGS.crossfadeDuration, 30);
        expect(getSetting(SETTINGS.crossfadeDuration)).toBe(12);
        setSetting(SETTINGS.crossfadeDuration, 0);
        expect(getSetting(SETTINGS.crossfadeDuration)).toBe(5);
    });

    test('donation prompts default on and persist an opt-out', () => {
        expect(getSetting(SETTINGS.donationPrompts)).toBe(true);
        setSetting(SETTINGS.donationPrompts, false);
        expect(getSetting(SETTINGS.donationPrompts)).toBe(false);
    });

    test('playback speed bounds and reset', () => {
        setSetting(SETTINGS.playbackSpeed, 2);
        expect(getSetting(SETTINGS.playbackSpeed)).toBe(2);
        setSetting(SETTINGS.playbackSpeed, 200);
        expect(getSetting(SETTINGS.playbackSpeed)).toBe(100);
        setSetting(SETTINGS.playbackSpeed, 0);
        expect(getSetting(SETTINGS.playbackSpeed)).toBe(0.01);
        resetSetting(SETTINGS.playbackSpeed);
        expect(getSetting(SETTINGS.playbackSpeed)).toBe(1);
    });
});
