import { describe, expect, it } from 'vitest';
import { formatGraphicEqApo, formatGraphicEqFilters, mapPointsToBands, parseGraphicEqImport } from './graphic-eq-text';

describe('graphic eq text', () => {
    it('formats an Equalizer APO GraphicEQ line', () => {
        expect(formatGraphicEqApo(-3, [100, 1000], [2, -1.25])).toBe('Preamp: -3.0 dB\nGraphicEQ: 100 2.0; 1000 -1.3');
    });

    it('formats filters with octave-spacing Q', () => {
        const text = formatGraphicEqFilters(0, [250, 500, 1000], [1, 0, -1]);
        expect(text.split('\n')).toEqual([
            'Preamp: 0.0 dB',
            'Filter 1: ON PK Fc 250 Hz Gain 1.0 dB Q 2.00',
            'Filter 2: ON PK Fc 500 Hz Gain 0.0 dB Q 0.94',
            'Filter 3: ON PK Fc 1000 Hz Gain -1.0 dB Q 2.00',
        ]);
    });

    it('parses filter lines, csv pairs and k suffixes', () => {
        const parsed = parseGraphicEqImport(
            'Preamp: -2.5 dB\nFilter 1: ON PK Fc 1k Hz Gain 3 dB Q 1\n100,-4\n2kHz 1.5'
        );
        expect(parsed.preamp).toBe(-2.5);
        expect(parsed.points).toEqual([
            { freq: 100, gain: -4 },
            { freq: 1000, gain: 3 },
            { freq: 2000, gain: 1.5 },
        ]);
    });

    it('maps points to the nearest band and clamps', () => {
        const points = [
            { freq: 100, gain: -20 },
            { freq: 1000, gain: 5 },
        ];
        expect(mapPointsToBands(points, [80, 900, 8000], { min: -12, max: 12 })).toEqual([-12, 5, 5]);
    });
});
