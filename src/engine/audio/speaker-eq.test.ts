import { describe, expect, it } from 'vitest';
import { spectrumToPoints, fillPinkNoise } from './room-measure';
import { autoPreamp, createSpeakerChannels, exportSpeakerEq, importSpeakerEq } from './speaker-eq';

describe('speaker eq', () => {
    it('creates flat channels for every speaker', () => {
        const channels = createSpeakerChannels();
        expect(Object.keys(channels)).toEqual(['FL', 'FR', 'C', 'LFE', 'SL', 'SR', 'SBL', 'SBR']);
        expect(channels.FL.bands).toHaveLength(10);
        expect(channels.FL.bands[1]?.freq).toBe(200);
        expect(channels.FL.targetId).toBe('harman_room');
    });

    it('lowers the preamp below the peak boost', () => {
        const [band] = createSpeakerChannels().FL.bands;
        expect(autoPreamp([{ ...band!, freq: 1000, gain: 6 }], 48000)).toBeLessThan(-5.5);
        expect(autoPreamp([{ ...band!, gain: -3 }], 48000)).toBe(0);
    });

    it('round-trips the JSON export for the active layout', () => {
        const channels = createSpeakerChannels();
        channels.FR = { ...channels.FR, preamp: -2, bands: [{ ...channels.FR.bands[0]!, gain: 3 }] };
        const exported = exportSpeakerEq('2.0', channels);
        expect(exported.channels.map((c) => c.id)).toEqual(['FL', 'FR']);
        const imported = importSpeakerEq(JSON.stringify(exported), createSpeakerChannels());
        expect(imported.config).toBe('2.0');
        expect(imported.loaded).toBe(2);
        expect(imported.channels.FR.preamp).toBe(-2);
        expect(imported.channels.FR.bands).toEqual([{ ...channels.FR.bands[0]!, id: 0, gain: 3 }]);
    });

    it('rejects JSON without a known layout', () => {
        expect(() => importSpeakerEq('{"config":"3.1","channels":[]}', createSpeakerChannels())).toThrow(
            'Invalid JSON format'
        );
    });
});

describe('room measurement', () => {
    it('normalizes the 500-2000 Hz band to 75 dB', () => {
        const spectrum = new Array<number>(4096).fill(-40);
        const points = spectrumToPoints(spectrum, 48000 / 8192);
        expect(points[0]?.freq).toBe(20);
        expect(points.every((p) => Math.abs(p.gain - 75) < 1e-9)).toBe(true);
    });

    it('fades pink noise in and out', () => {
        const data = new Float32Array(48000);
        fillPinkNoise(data, 48000, () => 1);
        expect(data[0]).toBe(0);
        expect(Math.abs(data[24000] ?? 0)).toBeGreaterThan(0);
    });
});
