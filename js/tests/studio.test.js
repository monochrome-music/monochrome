import { beforeEach, describe, expect, test, vi } from 'vitest';
import { playerStudio } from '../player/studio.js';
import { keyboardShortcuts, normalizeStudioValues, STUDIO_DEFAULTS, studioSettings } from '../storage.js';
import { createVocalStage, StudioEffects } from '../studio-effects.js';

const SAMPLE_RATE = 48000;

/** Renders a tone shared by both channels plus one in opposite phase, as a voice and wide instruments would be. */
async function renderThrough(connect, { centerHz = 1000, sideHz = 440, seconds = 1.5 } = {}) {
    const context = new OfflineAudioContext(2, SAMPLE_RATE * seconds, SAMPLE_RATE);
    const buffer = context.createBuffer(2, SAMPLE_RATE * seconds, SAMPLE_RATE);
    const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    for (let i = 0; i < left.length; i++) {
        const center = 0.4 * Math.sin((2 * Math.PI * centerHz * i) / SAMPLE_RATE);
        const side = 0.2 * Math.sin((2 * Math.PI * sideHz * i) / SAMPLE_RATE);
        left[i] = center + side;
        right[i] = center - side;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    (await connect(context, source)).connect(context.destination);
    source.start();
    return (await context.startRendering()).getChannelData(0);
}

/** Level of one frequency over the settled second half of a signal. */
function levelAt(samples, frequency) {
    const half = samples.subarray(samples.length / 2);
    let real = 0;
    let imaginary = 0;
    half.forEach((sample, i) => {
        const angle = (2 * Math.PI * frequency * i) / SAMPLE_RATE;
        real += sample * Math.cos(angle);
        imaginary += sample * Math.sin(angle);
    });
    return (2 * Math.hypot(real, imaginary)) / half.length;
}

describe('Studio', () => {
    beforeEach(() => localStorage.clear());

    test('keeps stored values in range and ignores broken ones', () => {
        expect(normalizeStudioValues({ speed: 100, pitch: -40, reverb: 'loud', keepPitch: 'no' })).toEqual({
            ...STUDIO_DEFAULTS,
            speed: 4,
            pitch: -12,
        });
    });

    test('takes over the speed saved before the Studio existed, for music only', () => {
        localStorage.setItem('audio-effects-speed', '1.5');
        localStorage.setItem('audio-effects-pitch-preserve', 'false');
        expect(studioSettings.get('music')).toMatchObject({ speed: 1.5, keepPitch: false });
        expect(studioSettings.get('podcast')).toEqual(STUDIO_DEFAULTS);
    });

    test('a remembered track keeps its values and leaves other tracks as they were', () => {
        const player = {
            ...playerStudio,
            currentTrack: { id: 1 },
            activeElement: document.createElement('audio'),
            updateMediaSessionPositionState: vi.fn(),
        };
        player.applyAudioEffects();
        player.setStudioValues({ pitch: -4 });
        player.setStudioRemembered(true);
        expect(player.getStudioValues().pitch).toBe(-4);

        player.currentTrack = { id: 2 };
        expect(player.getStudioValues().pitch).toBe(0);
        player.currentTrack = { id: 1 };
        expect(player.getStudioValues().pitch).toBe(-4);
    });

    test('a loop needs both marks, survives a misplaced mark, and ends with the track', () => {
        const element = { currentTime: 10, duration: 60, paused: true };
        const player = { ...playerStudio, currentTrack: { id: 1 }, activeElement: element };
        player.markSectionLoop('start');
        expect(player.isLoopingSection()).toBe(false);
        element.currentTime = 20;
        player.markSectionLoop('end');
        expect(player.getSectionLoop()).toMatchObject({ start: 10, end: 20 });

        element.currentTime = 30;
        player.markSectionLoop('start');
        expect(player.getSectionLoop()).toMatchObject({ start: 30, end: null });

        player.currentTrack = { id: 2 };
        expect(player.getSectionLoop()).toBeNull();
        player.clearSectionLoop();
    });

    test('vocal reduction removes the center and keeps the sides', async () => {
        const samples = await renderThrough((context, source) => {
            const stage = createVocalStage(context);
            stage.set(1);
            source.connect(stage.input);
            return stage.output;
        });
        expect(levelAt(samples, 1000)).toBeLessThan(0.01);
        expect(levelAt(samples, 440)).toBeCloseTo(0.2, 1);
    });

    test('pitch moves a tone down an octave without changing its length', async () => {
        const samples = await renderThrough(async (context, source) => {
            const effects = new StudioEffects(context, { onStagesChange: () => {}, onPitchError: () => {} });
            effects.update({ ...STUDIO_DEFAULTS, pitch: -12, naturalVoice: false });
            await effects.loadPitchStage();
            // The processor applies its settings through a message, so wait for one round trip
            await effects.pitchStage.input.latency();
            return effects.connect(source);
        });
        expect(levelAt(samples, 500)).toBeGreaterThan(0.2);
        expect(levelAt(samples, 1000)).toBeLessThan(0.05);
    });

    test('nothing joins the audio graph while every control is at its default', () => {
        const effects = new StudioEffects(new OfflineAudioContext(2, 128, SAMPLE_RATE), {
            onStagesChange: vi.fn(),
            onPitchError: vi.fn(),
        });
        const source = {};
        effects.update({ ...STUDIO_DEFAULTS, speed: 2 });
        expect(effects.connect(source)).toBe(source);
    });

    test('shortcuts saved by an older version still include new ones', () => {
        const { queue } = keyboardShortcuts.getDefaultShortcuts();
        localStorage.setItem('keyboard-shortcuts', JSON.stringify({ queue: { ...queue, key: 'x' } }));
        const shortcuts = keyboardShortcuts.getShortcuts();
        expect(shortcuts.queue.key).toBe('x');
        expect(shortcuts.pitchDown.key).toBe(',');
    });
});
