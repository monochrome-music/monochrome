import type { Placement } from './useAnchoredPosition';

type Side = 'top' | 'bottom';
type Align = 'start' | 'center' | 'end';

export function placementProps(placement: Placement): { side: Side; align: Align } {
    const [side, align] = placement.split('-');
    return {
        side: side === 'top' ? 'top' : 'bottom',
        align: align === 'start' || align === 'end' ? align : 'center',
    };
}
