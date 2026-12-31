import { beforeEach, describe, expect, it } from 'vitest';
import { claimAutoReload, isMissingFile } from './staleBuild';

describe('stale build', () => {
    beforeEach(() => sessionStorage.clear());

    it.each([
        'Failed to fetch dynamically imported module: https://monochrome.st/assets/artist-x.js',
        'error loading dynamically imported module: https://monochrome.st/assets/artist-x.js',
        'Importing a module script failed.',
        "'text/html' is not a valid JavaScript MIME type.",
        'Unable to preload CSS for /assets/artist-x.css',
    ])('recognises %s', (message) => expect(isMissingFile(new Error(message))).toBe(true));

    it('leaves ordinary crashes alone', () => {
        expect(isMissingFile(new Error("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    });

    it('reloads by itself at most once a minute', () => {
        expect(claimAutoReload(1_000_000)).toBe(true);
        expect(claimAutoReload(1_030_000)).toBe(false);
        expect(claimAutoReload(1_061_000)).toBe(true);
    });
});
