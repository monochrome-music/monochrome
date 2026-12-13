import { audioGraph, type CrossfadeOutput } from '@/engine/audio/graph';
import { getSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { PlayerCore } from './core';
import { runEqualPowerFade, waitUntil } from './crossfade';
import { loadElement, resetElement, resolveStream, waitForCanPlay, type StreamInfo } from './stream';

const crossfadeOnce = async (core: PlayerCore, fadeStart: number): Promise<boolean> => {
    const candidate = core.queue.findPlayable((track) => core.isPlayable(track));
    const oldElement = core.active;
    if (!candidate || oldElement.paused) return false;
    const nextElement = core.inactive;
    const track = candidate.entry.track;
    let stream: StreamInfo;
    try {
        stream = core.preloader.get(track.id) ?? (await resolveStream(track, core.quality));
    } catch {
        return false;
    }
    if (!stream.crossfadable) return false;
    const sequence = core.sequence;
    const current = () => core.sequence === sequence;
    const ctx = audioGraph.context;
    const oldGain = audioGraph.volumeParam;
    if (!ctx || !oldGain) return false;
    const oldGainValue = oldGain.value;
    let output: CrossfadeOutput | null = null;
    try {
        nextElement.pause();
        nextElement.volume = core.effectiveVolume(null);
        nextElement.playbackRate = oldElement.playbackRate;
        nextElement.preservesPitch = oldElement.preservesPitch;
        if (stream.preloader !== nextElement || !nextElement.src) loadElement(nextElement, stream.url);
        if (!(await waitForCanPlay(nextElement)) || !current()) return false;
        output = audioGraph.createCrossfadeOutput(nextElement);
        if (!output) return false;
        await nextElement.play();
        await waitUntil(() => oldElement.currentTime >= fadeStart, current);
        if (!current()) return false;
        await runEqualPowerFade(ctx, oldGain, output.gain.gain, getSetting(SETTINGS.crossfadeDuration), current);
        if (!current()) return false;
        oldGain.cancelScheduledValues(ctx.currentTime);
        oldGain.value = oldGainValue;
        oldElement.pause();
        core.queue.index = candidate.index;
        const handoff = output;
        output = null;
        await core.playFromQueue(0, { gesture: true, prepared: { element: nextElement, stream, output: handoff } });
        core.preloader.discard(track.id);
        return core.active === nextElement && !nextElement.paused;
    } catch {
        return false;
    } finally {
        output?.disconnect();
        if (core.active !== nextElement) resetElement(nextElement);
        oldGain.value = oldGainValue;
    }
};

export const createCrossfader = (core: PlayerCore) => {
    let running: Promise<boolean> | null = null;
    return (fadeStart: number): Promise<boolean> => {
        running ??= crossfadeOnce(core, fadeStart).finally(() => {
            running = null;
        });
        return running;
    };
};
