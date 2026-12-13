import { progressFraction, type JobTrack, type TrackProgress } from './progress';

const SPEED_WINDOW_MS = 3000;
const MAX_TRACK_FRACTION = 0.99;

interface MeterRow extends JobTrack {
    downloaded: number;
    received: number;
}

export interface MeterSnapshot {
    done: number;
    tracks: readonly JobTrack[];
    bytesPerSecond: number;
}

export class SpeedMeter {
    private readonly samples: [number, number][] = [];

    sample(bytes: number): number {
        const now = performance.now();
        this.samples.push([now, bytes]);
        while (this.samples.length > 2 && now - (this.samples[0]?.[0] ?? now) > SPEED_WINDOW_MS) this.samples.shift();
        const [startedAt, startBytes] = this.samples[0] ?? [now, bytes];
        return now - startedAt > 250 ? ((bytes - startBytes) * 1000) / (now - startedAt) : 0;
    }
}

export class BulkMeter {
    private readonly rows = new Map<number, MeterRow>();
    private readonly speedMeter = new SpeedMeter();
    private nextId = 0;
    private finished = 0;
    private bytes = 0;

    constructor(private readonly onChange: () => void) {}

    resetSection(): void {
        this.finished = 0;
    }

    start(title: string): number {
        const id = this.nextId++;
        this.rows.set(id, { id, title, phase: 'resolving', fraction: 0, downloaded: 0, received: 0 });
        this.onChange();
        return id;
    }

    update(id: number, progress: TrackProgress): void {
        const row = this.rows.get(id);
        if (!row) return;
        row.phase = progress.phase;
        if (progress.phase === 'downloading') {
            if (progress.receivedBytes > row.received) this.bytes += progress.receivedBytes - row.received;
            row.received = progress.receivedBytes;
            row.downloaded = Math.min(progressFraction(progress) ?? row.downloaded, MAX_TRACK_FRACTION);
            row.fraction = row.downloaded;
        } else if (progress.phase === 'converting') {
            row.fraction = progressFraction(progress) ?? row.fraction;
        }
        this.onChange();
    }

    finish(id: number): void {
        this.rows.delete(id);
        this.finished += 1;
        this.onChange();
    }

    snapshot(): MeterSnapshot {
        let partial = 0;
        for (const row of this.rows.values()) partial += row.downloaded;
        return {
            done: this.finished + partial,
            tracks: [...this.rows.values()].map(({ id, title, phase, fraction }) => ({ id, title, phase, fraction })),
            bytesPerSecond: this.rows.size ? this.speedMeter.sample(this.bytes) : 0,
        };
    }
}
