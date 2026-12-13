import { expect, test } from 'vitest';
import { catalogStreams, findNestedValue } from '../api/streams.js';

const extract = (manifest) => catalogStreams.extractStreamUrlFromManifest(manifest);

test('prefers the highest quality URL in plain and encoded manifests', () => {
    const urls = ['https://cdn.test/high.m4a', 'https://cdn.test/other.mp3', 'https://cdn.test/song.flac'];
    expect(extract({ urls })).toBe('https://cdn.test/song.flac');
    expect(extract(btoa(JSON.stringify({ urls })))).toBe('https://cdn.test/song.flac');
});

test('keeps the first URL when no URL names a quality', () => {
    expect(extract({ urls: ['https://cdn.test/a', 'https://cdn.test/b'] })).toBe('https://cdn.test/a');
});

test('finds a manifest nested inside a lookup response', () => {
    expect(findNestedValue({ data: [{ info: { manifest: 'abc' } }] }, 'manifest')).toBe('abc');
    expect(findNestedValue({ data: [{}] }, 'manifest')).toBeNull();
});
