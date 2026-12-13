import { describe, expect, test } from 'vitest';
import { bioPreview, cleanBio } from './bio';

describe('cleanBio', () => {
    test('strips catalog link markup down to the linked names', () => {
        expect(
            cleanBio(
                'Formed with [wimpLink artistId="123"]Thom Yorke[/wimpLink], [artist:9a-b]Jonny[/artist] and [[Ed|42]].'
            )
        ).toBe('Formed with Thom Yorke, Jonny and Ed.');
    });
});

describe('bioPreview', () => {
    test('truncates long biographies', () => {
        expect(bioPreview('a'.repeat(250))).toHaveLength(201);
        expect(bioPreview('short')).toBe('short');
    });
});
