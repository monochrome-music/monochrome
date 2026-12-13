export const HISTORY_SIZE = 25;
export const DATA_POINTS = 96;

const PROPAGATION_SPEED = 0.7;
const TARGET_FREQ = 22000;

export interface History {
    readonly writeIndex: number;
    line(index: number): Float32Array;
    readonly xLookup: Float32Array;
    advance(frequency: Uint8Array, sampleRate: number): void;
}

export const createHistory = (): History => {
    const lines = Array.from({ length: HISTORY_SIZE }, () => new Float32Array(DATA_POINTS));
    const xLookup = new Float32Array(DATA_POINTS);
    const pLookup = new Float32Array(DATA_POINTS);
    const empty = new Float32Array(DATA_POINTS);
    let writeIndex = 0;
    let accumulator = 0;

    for (let i = 0; i < DATA_POINTS; i++) {
        const x = i / (DATA_POINTS - 1);
        const p = Math.abs(x - 0.5) * 2;
        xLookup[i] = x;
        pLookup[i] = 1 - p * p * p;
    }

    return {
        get writeIndex() {
            return writeIndex;
        },
        xLookup,
        line: (index) => lines[index] ?? empty,
        advance(frequency, sampleRate) {
            accumulator += PROPAGATION_SPEED;
            if (accumulator < 1) return;
            accumulator -= 1;
            const len = Math.floor(frequency.length * Math.min(1, TARGET_FREQ / (sampleRate / 2)));
            const line = lines[writeIndex];
            if (line) {
                for (let i = 0; i < DATA_POINTS; i++) {
                    line[i] = ((frequency[((xLookup[i] ?? 0) * len) | 0] ?? 0) / 255) * (pLookup[i] ?? 0);
                }
            }
            writeIndex = (writeIndex + 1) % HISTORY_SIZE;
        },
    };
};
