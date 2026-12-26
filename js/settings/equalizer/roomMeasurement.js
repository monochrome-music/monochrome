const DURATION_SECONDS = 5;
const SETTLE_SECONDS = 0.3;
const POINTS_PER_OCTAVE = 24;
const TARGET_MIDRANGE_DB = 75;

/** Quiet pink noise with a 100 ms fade at each end, from Paul Kellet's refined filter coefficients. */
function createPinkNoise(context) {
    const { sampleRate } = context;
    const buffer = context.createBuffer(1, sampleRate * DURATION_SECONDS, sampleRate);
    const samples = buffer.getChannelData(0);
    let [b0, b1, b2, b3, b4, b5, b6] = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < samples.length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
        const time = i / sampleRate;
        const envelope = Math.min(1, time / 0.1, (DURATION_SECONDS - time) / 0.1);
        samples[i] = pink * 0.04 * envelope;
    }
    return buffer;
}

/** Averages the captured bins into log-spaced points and sets the midrange (500 to 2000 Hz) to 75 dB. */
function toResponseCurve(averages, binHz) {
    const points = [];
    for (let freq = 20; freq <= 20000; freq *= Math.pow(2, 1 / POINTS_PER_OCTAVE)) {
        const bin = Math.round(freq / binHz);
        if (bin >= averages.length) break;
        const near = averages.slice(Math.max(0, bin - 2), bin + 3);
        points.push({ freq, gain: near.reduce((sum, value) => sum + value, 0) / near.length });
    }
    const midrange = points.filter(({ freq }) => freq >= 500 && freq <= 2000);
    const average = midrange.length ? midrange.reduce((sum, { gain }) => sum + gain, 0) / midrange.length : 0;
    return points.map(({ freq, gain }) => ({ freq, gain: gain + TARGET_MIDRANGE_DB - average }));
}

/**
 * Plays pink noise through the speakers and records the room response through the microphone.
 *
 * @param {(percent: number) => void} onProgress
 * @returns {Promise<{ freq: number, gain: number }[]>}
 */
export async function measureRoom(onProgress) {
    let context;
    let stream;
    try {
        stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
        context = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });

        const noise = context.createBufferSource();
        noise.buffer = createPinkNoise(context);
        noise.connect(context.destination);

        const analyser = context.createAnalyser();
        analyser.fftSize = 8192;
        analyser.smoothingTimeConstant = 0.3;
        context.createMediaStreamSource(stream).connect(analyser);

        const frame = new Float32Array(analyser.frequencyBinCount);
        const totals = new Float64Array(analyser.frequencyBinCount);
        let frameCount = 0;

        noise.start();
        const startTime = context.currentTime;
        await new Promise((resolve) => {
            const tick = () => {
                const elapsed = context.currentTime - startTime;
                if (elapsed >= DURATION_SECONDS) {
                    resolve();
                    return;
                }
                onProgress(Math.round((elapsed / DURATION_SECONDS) * 100));
                if (elapsed > SETTLE_SECONDS) {
                    analyser.getFloatFrequencyData(frame);
                    for (let i = 0; i < frame.length; i++) {
                        if (frame[i] !== -Infinity) totals[i] += frame[i];
                    }
                    frameCount++;
                }
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
        });
        noise.stop();

        if (frameCount === 0) throw new Error('No Frames Captured');
        return toResponseCurve(
            totals.map((total) => total / frameCount),
            context.sampleRate / analyser.fftSize
        );
    } finally {
        stream?.getTracks().forEach((track) => track.stop());
        if (context && context.state !== 'closed') context.close().catch(() => {});
    }
}
