import { describe, expect, it } from 'vitest';
import { explicitFirst, explicitFit } from './track-version';

describe('explicit editions', () => {
    it('moves the explicit edition ahead of its clean twin and leaves the rest in place', () => {
        const items = [
            { id: 'clean', key: 'a', explicit: false },
            { id: 'other', key: 'b', explicit: false },
            { id: 'explicit', key: 'a', explicit: true },
        ];
        expect(explicitFirst(items, (item) => item.key).map((item) => item.id)).toEqual(['explicit', 'other', 'clean']);
    });

    it('leans explicit only when the target is unknown or explicit', () => {
        expect(explicitFit({ explicit: true }, null)).toBeGreaterThan(explicitFit({ explicit: false }, null));
        expect(explicitFit({ explicit: true }, false)).toBe(0);
        expect(explicitFit({ explicit: false }, true)).toBeLessThan(0);
    });
});
