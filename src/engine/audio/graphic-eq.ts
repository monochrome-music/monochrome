import { getSetting, setSetting } from '@/engine/storage/settings';
import { defaultQ, generateFrequencies, interpolateGains } from './eq-presets';
import { clampBands, clampFreq, GRAPHIC_EQ, type FreqRange } from './eq-storage';
import { chainFilters } from './mid-side';
import { dbToGain, disconnect, type AudioStage } from './stage';

export interface GraphicEqSnapshot {
    enabled: boolean;
    bandCount: number;
    freqRange: FreqRange;
    frequencies: number[];
    gains: number[];
    preamp: number;
    preset: string;
}

interface GraphicEqNodes {
    preamp: GainNode;
    filters: BiquadFilterNode[];
    output: GainNode;
}

const clampGain = (gain: number) => Math.max(-30, Math.min(30, Number.isFinite(gain) ? gain : 0));

const load = (): GraphicEqSnapshot => {
    const bandCount = getSetting(GRAPHIC_EQ.bandCount);
    const freqRange = getSetting(GRAPHIC_EQ.freqRange);
    const stored = getSetting(GRAPHIC_EQ.gains);
    return {
        enabled: getSetting(GRAPHIC_EQ.enabled),
        bandCount,
        freqRange,
        frequencies: generateFrequencies(bandCount, freqRange.min, freqRange.max),
        gains: stored.length ? interpolateGains(stored, bandCount) : new Array<number>(bandCount).fill(0),
        preamp: getSetting(GRAPHIC_EQ.preamp),
        preset: stored.some((gain) => gain !== 0) ? '' : 'flat',
    };
};

export class GraphicEq implements AudioStage {
    private state = load();
    private nodes: GraphicEqNodes | null = null;
    private readonly listeners = new Set<() => void>();

    constructor(private readonly reconnect: () => void) {}

    get snapshot(): GraphicEqSnapshot {
        return this.state;
    }

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    attach(input: AudioNode): AudioNode {
        this.nodes ??= this.build(input.context);
        input.connect(this.nodes.preamp);
        chainFilters(this.nodes.preamp, this.nodes.filters, this.nodes.output);
        return this.nodes.output;
    }

    detach(): void {
        if (this.nodes) disconnect(this.nodes.preamp, this.nodes.output, ...this.nodes.filters);
    }

    release(): void {
        this.detach();
        this.nodes = null;
    }

    setEnabled(enabled: boolean): void {
        setSetting(GRAPHIC_EQ.enabled, enabled);
        this.commit({ enabled }, true);
    }

    setBandGain(index: number, gainDb: number): void {
        if (index < 0 || index >= this.state.bandCount) return;
        const gains = [...this.state.gains];
        gains[index] = clampGain(gainDb);
        this.setGains(gains, '');
    }

    applyPreset(key: string, gains: readonly number[]): void {
        this.setGains(interpolateGains(gains, this.state.bandCount).map(clampGain), key);
    }

    setBandCount(count: number): void {
        const bandCount = clampBands(count);
        if (bandCount === this.state.bandCount) return;
        const gains = interpolateGains(this.state.gains, bandCount);
        setSetting(GRAPHIC_EQ.bandCount, bandCount);
        setSetting(GRAPHIC_EQ.gains, gains);
        const { min, max } = this.state.freqRange;
        this.commit({ bandCount, gains, frequencies: generateFrequencies(bandCount, min, max) }, true);
    }

    setFreqRange(minFreq: number, maxFreq: number): void {
        const min = clampFreq(minFreq, 25);
        const max = clampFreq(maxFreq, 20000);
        if (min >= max || (min === this.state.freqRange.min && max === this.state.freqRange.max)) return;
        setSetting(GRAPHIC_EQ.freqRange, { min, max });
        this.commit(
            { freqRange: { min, max }, frequencies: generateFrequencies(this.state.bandCount, min, max) },
            true
        );
    }

    setPreamp(db: number): void {
        setSetting(GRAPHIC_EQ.preamp, Number.isFinite(db) ? db : 0);
        const preamp = getSetting(GRAPHIC_EQ.preamp);
        if (this.nodes)
            this.nodes.preamp.gain.setTargetAtTime(dbToGain(preamp), this.nodes.preamp.context.currentTime, 0.01);
        this.commit({ preamp });
    }

    private setGains(gains: number[], preset: string): void {
        setSetting(GRAPHIC_EQ.gains, gains);
        if (this.nodes) {
            const now = this.nodes.preamp.context.currentTime;
            this.nodes.filters.forEach((filter, i) => filter.gain.setTargetAtTime(gains[i] ?? 0, now, 0.01));
        }
        this.commit({ gains, preset });
    }

    private commit(next: Partial<GraphicEqSnapshot>, structural = false): void {
        this.state = { ...this.state, ...next };
        if (structural) {
            this.detach();
            this.nodes = null;
            this.reconnect();
        }
        for (const listener of this.listeners) listener();
    }

    private build(ctx: BaseAudioContext): GraphicEqNodes {
        const preamp = ctx.createGain();
        preamp.gain.value = dbToGain(this.state.preamp);
        const q = defaultQ(this.state.bandCount);
        const filters = this.state.frequencies.map((freq, i) => {
            const filter = ctx.createBiquadFilter();
            filter.type = 'peaking';
            filter.frequency.value = freq;
            filter.Q.value = q;
            filter.gain.value = this.state.gains[i] ?? 0;
            return filter;
        });
        return { preamp, filters, output: ctx.createGain() };
    }
}
