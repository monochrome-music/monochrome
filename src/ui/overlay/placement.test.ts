import { describe, expect, it } from 'vitest';
import { placementProps } from './placement';

describe('placementProps', () => {
    it('maps placements to side and align', () => {
        expect(placementProps('bottom-start')).toEqual({ side: 'bottom', align: 'start' });
        expect(placementProps('bottom-end')).toEqual({ side: 'bottom', align: 'end' });
        expect(placementProps('top')).toEqual({ side: 'top', align: 'center' });
        expect(placementProps('top-end')).toEqual({ side: 'top', align: 'end' });
    });
});
