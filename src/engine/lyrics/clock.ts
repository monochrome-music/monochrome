export type LyricsTimeEvent = 'timeupdate' | 'play' | 'pause' | 'seeked';

export interface LyricsTimeSource {
    currentTime(): number;
    paused(): boolean;
    subscribe(listener: (event: LyricsTimeEvent) => void): () => void;
}

interface LyricsTimeTarget {
    currentTime: number;
}

export const syncLyricsClock = (
    source: LyricsTimeSource,
    target: LyricsTimeTarget,
    offsetMs: () => number = () => 0
): (() => void) => {
    let baseMs = source.currentTime() * 1000;
    let baseAt = performance.now();
    let frame: number | null = null;

    const stop = () => {
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;
    };
    const resync = () => {
        baseMs = source.currentTime() * 1000;
        baseAt = performance.now();
        target.currentTime = baseMs - offsetMs();
    };
    const tick = () => {
        if (source.paused()) return stop();
        target.currentTime = baseMs + (performance.now() - baseAt) - offsetMs();
        frame = requestAnimationFrame(tick);
    };
    const start = () => {
        stop();
        resync();
        tick();
    };

    const unsubscribe = source.subscribe((event) => {
        if (event === 'play') start();
        else if (event === 'pause') stop();
        else resync();
    });
    resync();
    if (!source.paused()) tick();

    return () => {
        stop();
        unsubscribe();
    };
};
