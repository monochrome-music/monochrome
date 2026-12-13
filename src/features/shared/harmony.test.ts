import { describe, expect, it } from 'vitest';
import { harmonyUrl } from './harmony';

describe('harmonyUrl', () => {
    it('looks the release up by GTIN', () => {
        expect(harmonyUrl('0602445 79')).toBe(
            'https://harmony.pulsewidth.org.uk/release?url=&gtin=0602445%2079&region=&musicbrainz=&deezer=&itunes=&spotify=&beatport='
        );
    });
});
