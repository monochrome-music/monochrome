import { getSetting, setSetting } from '@/engine/storage/settings';
import { peakResponseDb, type EqBand, type EqChannel, type FilterKind } from './biquad';
import { formatEqText, parseEqText } from './eq-text';
import { defaultQ, generateFrequencies, interpolateGains, presetsForBandCount } from './eq-presets';
import { clampBands, clampFreq, EQ, loadEqSnapshot, writeBandList, type EqSnapshot } from './eq-storage';
import { chainFilters, createMidSideStage } from './mid-side';
import { dbToGain, disconnect, type AudioStage } from './stage';

interface EqNodes {
    preamp: GainNode;
    filters: BiquadFilterNode[];
    output: GainNode;
    mid: BiquadFilterNode[];
    side: BiquadFilterNode[];
    midSide: AudioStage | null;
}

export class Equalizer implements AudioStage {
    private state = loadEqSnapshot();
    private nodes: EqNodes | null = null;
    private sampleRate = 48000;
    private readonly listeners = new Set<() => void>();

    constructor(private readonly reconnect: () => void) {}

    get snapshot(): EqSnapshot {
        return this.state;
    }

    get enabled(): boolean {
        return this.state.enabled && this.state.bandCount > 0;
    }

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    attach(input: AudioNode): AudioNode {
        this.sampleRate = input.context.sampleRate;
        this.nodes ??= this.build(input.context);
        input.connect(this.nodes.preamp);
        if (this.nodes.midSide) return this.nodes.midSide.attach(this.nodes.preamp);
        chainFilters(this.nodes.preamp, this.nodes.filters, this.nodes.output);
        return this.nodes.output;
    }

    detach(): void {
        if (!this.nodes) return;
        disconnect(this.nodes.preamp, this.nodes.output, ...this.nodes.filters);
        this.nodes.midSide?.detach();
    }

    release(): void {
        this.detach();
        this.nodes = null;
    }

    setEnabled(enabled: boolean): void {
        setSetting(EQ.enabled, enabled);
        this.commit({ enabled }, true);
    }

    setBandCount(count: number): void {
        const bandCount = clampBands(count);
        if (bandCount === this.state.bandCount) return;
        setSetting(EQ.bandCount, bandCount);
        const { min, max } = this.state.freqRange;
        this.replaceBands({
            bandCount,
            frequencies: generateFrequencies(bandCount, min, max),
            gains: interpolateGains(this.state.gains, bandCount),
            types: new Array<FilterKind>(bandCount).fill('peaking'),
            qs: new Array<number>(bandCount).fill(defaultQ(bandCount)),
            channels: new Array<EqChannel>(bandCount).fill('stereo'),
            preset: this.state.preset,
        });
    }

    setFreqRange(minFreq: number, maxFreq: number): boolean {
        const min = clampFreq(minFreq, 20);
        const max = clampFreq(maxFreq, 20000);
        if (min >= max) return false;
        setSetting(EQ.freqMax, max);
        setSetting(EQ.freqMin, min);
        this.replaceBands({
            freqRange: { min, max },
            frequencies: generateFrequencies(this.state.bandCount, min, max),
            preset: this.state.preset,
        });
        return true;
    }

    setGainRange(min: number, max: number): void {
        setSetting(EQ.rangeMin, min);
        setSetting(EQ.rangeMax, max);
        this.commit({ gainRange: { min: getSetting(EQ.rangeMin), max: getSetting(EQ.rangeMax) } });
    }

    setBandGain(index: number, gainDb: number): void {
        if (index < 0 || index >= this.state.bandCount) return;
        const gains = [...this.state.gains];
        gains[index] = this.clampGain(gainDb);
        this.setGains(gains);
    }

    setAllGains(gains: readonly number[], preset = ''): void {
        const sized = gains.length === this.state.bandCount ? gains : interpolateGains(gains, this.state.bandCount);
        this.setGains(
            sized.map((g) => this.clampGain(g)),
            preset
        );
    }

    applyPreset(key: string): void {
        const custom = getSetting(EQ.customPresets)[key];
        const preset = custom ?? presetsForBandCount(this.state.bandCount)[key];
        this.setAllGains(preset?.gains ?? this.state.gains, preset ? key : '');
    }

    reset(): void {
        this.setAllGains(new Array<number>(this.state.bandCount).fill(0), 'flat');
    }

    setPreamp(db: number): void {
        setSetting(EQ.preamp, Number.isFinite(db) ? db : 0);
        const preamp = getSetting(EQ.preamp);
        if (this.nodes)
            this.nodes.preamp.gain.setTargetAtTime(dbToGain(preamp), this.nodes.preamp.context.currentTime, 0.01);
        this.commit({ preamp });
    }

    applyBands(bands: readonly EqBand[], { skipPreamp = false } = {}): string {
        const enabled = bands.filter((b) => b.enabled);
        if (!enabled.length) return '';
        if (!skipPreamp) {
            const peak = peakResponseDb(enabled, this.sampleRate);
            this.setPreamp(peak > 0 ? -Math.round(peak * 10) / 10 : 0);
        }
        this.loadBands(
            [...enabled].sort((a, b) => a.freq - b.freq),
            1
        );
        return this.exportText();
    }

    exportText(): string {
        const { frequencies, gains, types, qs, preamp } = this.state;
        return formatEqText(
            preamp,
            frequencies.map((freq, i) => ({
                freq,
                type: types[i] ?? 'peaking',
                gain: gains[i] ?? 0,
                q: qs[i] ?? defaultQ(frequencies.length),
            }))
        );
    }

    importText(text: string): boolean {
        const parsed = parseEqText(text);
        if (!parsed) return false;
        this.setPreamp(parsed.preamp);
        const count = clampBands(parsed.filters.length);
        this.loadBands(
            parsed.filters.map((f) => ({ ...f, channel: 'stereo' as const })),
            defaultQ(count)
        );
        return true;
    }

    private loadBands(bands: readonly Pick<EqBand, 'freq' | 'type' | 'gain' | 'q' | 'channel'>[], qFill: number): void {
        const count = clampBands(bands.length);
        const used = bands.slice(0, count);
        const maxFreq = this.sampleRate / 2 - 1;
        const frequencies = used.map((b) => Math.round(Math.min(b.freq, maxFreq)));
        const pad = <T>(values: T[], fill: T) => [...values, ...new Array<T>(count - values.length).fill(fill)];
        while (frequencies.length < count) {
            frequencies.push(Math.round(Math.min((frequencies[frequencies.length - 1] ?? 1000) * 2, maxFreq)));
        }
        setSetting(EQ.bandCount, count);
        this.replaceBands({
            bandCount: count,
            frequencies,
            types: pad<FilterKind>(
                used.map((b) => b.type),
                'peaking'
            ),
            qs: pad(
                used.map((b) => b.q),
                qFill
            ),
            gains: pad(
                used.map((b) => this.clampGain(b.gain)),
                0
            ),
            channels: pad<EqChannel>(
                used.map((b) => b.channel),
                'stereo'
            ),
        });
    }

    private clampGain(gain: number): number {
        return Math.max(this.state.gainRange.min, Math.min(this.state.gainRange.max, gain));
    }

    private setGains(gains: number[], preset = ''): void {
        writeBandList(EQ.gains, gains);
        setSetting(EQ.preset, preset);
        this.commit({ gains, preset });
        this.syncParams(0.01);
    }

    private replaceBands(changes: Partial<EqSnapshot>): void {
        const next = { preset: '', ...changes };
        const merged = { ...this.state, ...next };
        setSetting(EQ.preset, merged.preset);
        writeBandList(EQ.customFrequencies, merged.frequencies);
        writeBandList(EQ.gains, merged.gains);
        writeBandList(EQ.types, merged.types);
        writeBandList(EQ.qs, merged.qs);
        writeBandList(EQ.channels, merged.channels);
        const structural =
            !this.nodes ||
            this.nodes.filters.length !== merged.bandCount ||
            !!this.nodes.midSide !== merged.channels.some((c) => c !== 'stereo');
        this.commit(next, structural);
        if (!structural) this.syncParams(0.005);
    }

    private commit(next: Partial<EqSnapshot>, structural = false): void {
        this.state = { ...this.state, ...next };
        if (structural) {
            this.detach();
            this.nodes = null;
            this.reconnect();
        }
        for (const listener of this.listeners) listener();
    }

    private bandGains(skip: EqChannel | null): number[] {
        return this.state.gains.map((g, i) => (skip && this.state.channels[i] === skip ? 0 : g));
    }

    private build(ctx: BaseAudioContext): EqNodes {
        const preamp = ctx.createGain();
        preamp.gain.value = dbToGain(this.state.preamp);
        const make = (gains: number[]) =>
            this.state.frequencies.map((freq, i) => {
                const filter = ctx.createBiquadFilter();
                filter.type = this.state.types[i] ?? 'peaking';
                filter.frequency.value = freq;
                filter.Q.value = this.state.qs[i] ?? defaultQ(this.state.bandCount);
                filter.gain.value = gains[i] ?? 0;
                return filter;
            });
        const useMidSide = this.state.channels.some((c) => c !== 'stereo');
        const mid = useMidSide ? make(this.bandGains('side')) : [];
        const side = useMidSide ? make(this.bandGains('mid')) : [];
        return {
            preamp,
            filters: make(this.state.gains),
            output: ctx.createGain(),
            mid,
            side,
            midSide: useMidSide ? createMidSideStage(ctx, mid, side) : null,
        };
    }

    private syncParams(tau: number): void {
        if (!this.nodes) return;
        const now = this.nodes.preamp.context.currentTime;
        const update = (filters: BiquadFilterNode[], gains: number[]) =>
            filters.forEach((filter, i) => {
                filter.type = this.state.types[i] ?? 'peaking';
                filter.frequency.setTargetAtTime(this.state.frequencies[i] ?? 1000, now, tau);
                filter.Q.setTargetAtTime(this.state.qs[i] ?? 1, now, tau);
                filter.gain.setTargetAtTime(gains[i] ?? 0, now, tau);
            });
        update(this.nodes.filters, this.state.gains);
        update(this.nodes.mid, this.bandGains('side'));
        update(this.nodes.side, this.bandGains('mid'));
    }
}
