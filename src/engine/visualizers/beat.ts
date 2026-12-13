interface BeatState {
    kick: number;
    intensity: number;
    sensitivity: number;
    energyAverage: number;
    upbeatSmoother: number;
    lastBeatTime: number;
    lastIntensity: number;
}

interface BeatInput {
    readonly frequency: Uint8Array;
    readonly binSize: number;
    readonly volume: number;
    readonly now: number;
    readonly smartIntensity: boolean;
    readonly sensitivity: number;
}

const BASS_CUTOFF_HZ = 250;

export const createBeatState = (): BeatState => ({
    kick: 0,
    intensity: 0,
    sensitivity: 0.5,
    energyAverage: 0.3,
    upbeatSmoother: 0,
    lastBeatTime: 0,
    lastIntensity: 0,
});

export const smartSensitivity = (energyAverage: number): number => {
    if (energyAverage > 0.4) return 0.7;
    if (energyAverage > 0.2) return 0.1 + ((energyAverage - 0.2) / 0.2) * 0.6;
    return 0.1;
};

const bassPeak = (frequency: Uint8Array, binSize: number): number => {
    const bins = Math.max(1, Math.floor(BASS_CUTOFF_HZ / binSize));
    let peak = 0;
    for (let i = 1; i <= bins && i < frequency.length; i++) {
        const value = frequency[i] ?? 0;
        if (value > peak) peak = value;
    }
    return peak;
};

export const updateBeat = (state: BeatState, input: BeatInput): void => {
    const volume = 10 * Math.max(input.volume, 0.1);
    const bass = bassPeak(input.frequency, input.binSize) / 255 / volume;
    const intensity = bass * bass * 10;

    state.energyAverage = state.energyAverage * 0.99 + intensity * 0.01;
    state.upbeatSmoother = state.upbeatSmoother * 0.92 + intensity * 0.08;

    const threshold = state.energyAverage < 0.3 ? 0.5 + (0.3 - state.energyAverage) * 2 : 0.5;

    if (intensity <= threshold * 0.7) {
        state.kick *= 0.95;
    } else if (intensity > state.lastIntensity + 0.03 && input.now - state.lastBeatTime > 50) {
        state.kick = 1;
        state.lastBeatTime = input.now;
    } else if (state.upbeatSmoother > 0.6 && state.energyAverage > 0.4) {
        const upbeatLevel = (state.upbeatSmoother - 0.6) / 0.4;
        state.kick = state.kick < upbeatLevel ? upbeatLevel : state.kick * 0.95;
    } else {
        state.kick *= 0.9;
    }

    state.lastIntensity = intensity;
    state.intensity = intensity;
    state.sensitivity = input.smartIntensity ? smartSensitivity(state.energyAverage) : input.sensitivity;
};
