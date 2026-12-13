import { beforeEach, describe, expect, test } from 'vitest';
import type { Artist } from '../types';
import { addRecent, clearRecents, getRecents } from './recent';
import { getSetting, resetSetting, setSetting } from './settings';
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
