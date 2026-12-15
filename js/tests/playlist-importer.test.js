import { describe, expect, it } from 'vitest';
import { findBestMatch } from '../playlist-importer.js';
import { parseExplicit } from '../track-version.js';

const item = (title, explicit, extra = {}) => ({
    title,
    explicit,
    artist: { name: 'Kanye West' },
    artists: [{ name: 'Kanye West' }],
    album: { title: 'The College Dropout' },
    ...extra,
});

describe('findBestMatch', () => {
    it('prefers the explicit version when the row is explicit', () => {
        const clean = item('All Falls Down', false, { id: 'clean' });
        const dirty = item('All Falls Down', true, { id: 'dirty' });
        const match = findBestMatch([clean, dirty], 'Kanye West', '', {}, 'All Falls Down', '', true);
        expect(match.id).toBe('dirty');
    });

    it('skips clean-titled candidates for an untagged title', () => {
        const clean = item('All Falls Down (Clean)', true, { id: 'clean' });
        const censored = item('All Falls Down - Censored', false, { id: 'censored' });
        expect(findBestMatch([clean, censored], 'Kanye West', '', {}, 'All Falls Down', '', true)).toBeNull();
    });

    it('still matches a clean-only result when no explicit version exists', () => {
        const clean = item('All Falls Down', false, { id: 'clean' });
        expect(findBestMatch([clean], 'Kanye West', '', {}, 'All Falls Down', '', true).id).toBe('clean');
    });

    it('uses an ISRC match first', () => {
        const a = item('Other', false, { id: 'a', isrc: 'USDJ20301703' });
        const b = item('All Falls Down', true, { id: 'b' });
        expect(findBestMatch([b, a], 'Kanye West', '', {}, 'All Falls Down', 'USDJ2-0301703', true).id).toBe('a');
    });
});

describe('parseExplicit', () => {
    it('reads common spellings', () => {
        expect(parseExplicit('true')).toBe(true);
        expect(parseExplicit('TRUE')).toBe(true);
        expect(parseExplicit('false')).toBe(false);
        expect(parseExplicit('')).toBeNull();
    });
});
