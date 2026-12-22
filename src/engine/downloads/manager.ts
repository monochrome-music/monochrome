import { i18n } from '@/i18n';
import { formatList } from '@/i18n/format';
import { isAbortError } from '@/lib/async';
import { uuid } from '@/lib/id';
import { describeDownloadError } from './errors';
import type { JobTrack } from './progress';

type JobStatus = 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelled';

export interface JobProgress {
    fraction: number | null;
    label: string;
    current: number;
    total: number;
    failed: number;
    tracks: readonly JobTrack[];
    bytesPerSecond: number;
    receivedBytes?: number;
    totalBytes?: number | null;
}

interface JobOutcome {
    total: number;
    failed: number;
    firstError: string | null;
    failedTitles?: readonly string[];
    lossyTitles?: readonly string[];
}

export const describeFailedTracks = (titles: readonly string[] | undefined, limit = 3): string => {
    if (!titles?.length) return '';
    const shown = formatList(titles.slice(0, limit), { type: 'unit' });
    const rest = titles.length - limit;
    return rest > 0 ? i18n.t('engine.downloads.failedMore', { titles: shown, count: rest }) : shown;
};

interface JobSpec {
    key: string;
    kind: string;
    title: string;
    subtitle: string;
    cover: string | null;
    coverKey?: string;
    total: number;
    run(context: { signal: AbortSignal; report(progress: Partial<JobProgress>): void }): Promise<JobOutcome | void>;
}

export interface DownloadJob {
    id: string;
    key: string;
    kind: string;
    title: string;
    subtitle: string;
    cover: string | null;
    coverKey?: string;
    status: JobStatus;
    progress: JobProgress;
    error: string | null;
    outcome: JobOutcome | null;
    createdAt: number;
    retryable: boolean;
}

type JobsListener = (jobs: readonly DownloadJob[]) => void;

const IDLE = { tracks: [], bytesPerSecond: 0 } satisfies Pick<JobProgress, 'tracks' | 'bytesPerSecond'>;

const ACTIVE: ReadonlySet<JobStatus> = new Set(['queued', 'running']);

const outcomeStatus = (outcome: JobOutcome | null): JobStatus => {
    if (!outcome?.failed) return 'completed';
    return outcome.failed >= outcome.total ? 'failed' : 'partial';
};

export class DownloadManager {
    private jobs: DownloadJob[] = [];
    private readonly specs = new Map<string, JobSpec>();
    private readonly controllers = new Map<string, AbortController>();
    private readonly listeners = new Set<JobsListener>();
    private readonly waiters = new Map<string, Set<(job: DownloadJob) => void>>();

    constructor(private concurrency = 2) {}

    setConcurrency(value: number): void {
        this.concurrency = Math.max(1, Math.floor(value));
        this.pump();
    }

    snapshot(): readonly DownloadJob[] {
        return this.jobs;
    }

    subscribe(listener: JobsListener): () => void {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    restore(jobs: readonly DownloadJob[]): void {
        const known = new Set(this.jobs.map((job) => job.id));
        const restored = jobs
            .filter((job) => !known.has(job.id))
            .map((job): DownloadJob => {
                const interrupted = ACTIVE.has(job.status);
                return {
                    ...job,
                    retryable: false,
                    progress: { ...job.progress, ...IDLE },
                    ...(interrupted
                        ? { status: 'failed' as const, error: i18n.t('engine.downloads.errors.interrupted') }
                        : {}),
                };
            });
        if (!restored.length) return;
        this.jobs = [...restored, ...this.jobs];
        this.emit();
    }

    waitForCompletion(id: string): Promise<DownloadJob | undefined> {
        const job = this.find(id);
        if (!job || !ACTIVE.has(job.status)) return Promise.resolve(job);
        return new Promise((resolve) => {
            const waiting = this.waiters.get(id) ?? new Set();
            waiting.add(resolve);
            this.waiters.set(id, waiting);
        });
    }

    isActive(key: string): boolean {
        return this.jobs.some((job) => job.key === key && ACTIVE.has(job.status));
    }

    enqueue(spec: JobSpec): string | null {
        if (this.isActive(spec.key)) return null;
        const id = uuid();
        this.specs.set(id, spec);
        this.jobs = [
            ...this.jobs,
            {
                id,
                key: spec.key,
                kind: spec.kind,
                title: spec.title,
                subtitle: spec.subtitle,
                cover: spec.cover,
                ...(spec.coverKey ? { coverKey: spec.coverKey } : {}),
                status: 'queued',
                progress: {
                    fraction: null,
                    label: i18n.t('engine.downloads.progress.queued'),
                    current: 0,
                    total: spec.total,
                    failed: 0,
                    ...IDLE,
                },
                error: null,
                outcome: null,
                createdAt: Date.now(),
                retryable: true,
            },
        ];
        this.emit();
        this.pump();
        return id;
    }

    cancel(id: string): void {
        const job = this.find(id);
        if (!job || !ACTIVE.has(job.status)) return;
        this.controllers.get(id)?.abort();
        this.update(id, {
            status: 'cancelled',
            progress: { ...job.progress, label: i18n.t('engine.downloads.progress.cancelled'), ...IDLE },
        });
        this.pump();
    }

    retry(id: string): void {
        const job = this.find(id);
        if (!job || !this.specs.has(id) || ACTIVE.has(job.status) || this.isActive(job.key)) return;
        this.update(id, {
            status: 'queued',
            error: null,
            outcome: null,
            progress: {
                ...job.progress,
                fraction: null,
                label: i18n.t('engine.downloads.progress.queued'),
                current: 0,
                failed: 0,
                ...IDLE,
            },
        });
        this.pump();
    }

    remove(id: string): void {
        this.cancel(id);
        this.specs.delete(id);
        this.jobs = this.jobs.filter((job) => job.id !== id);
        this.emit();
    }

    clearFinished(): void {
        for (const job of this.jobs) if (!ACTIVE.has(job.status)) this.specs.delete(job.id);
        this.jobs = this.jobs.filter((job) => ACTIVE.has(job.status));
        this.emit();
    }

    private find(id: string) {
        return this.jobs.find((job) => job.id === id);
    }

    private update(id: string, patch: Partial<DownloadJob>) {
        const index = this.jobs.findIndex((job) => job.id === id);
        const job = this.jobs[index];
        if (!job) return;
        const next = { ...job, ...patch };
        this.jobs = this.jobs.slice();
        this.jobs[index] = next;
        if (!ACTIVE.has(next.status)) {
            this.waiters.get(id)?.forEach((resolve) => resolve(next));
            this.waiters.delete(id);
        }
        this.emit();
    }

    private emit() {
        for (const listener of this.listeners) listener(this.jobs);
    }

    private pump() {
        // A cancelled worker still owns its slot until its cleanup finishes.
        while (this.controllers.size < this.concurrency) {
            const next = this.jobs.find((job) => job.status === 'queued' && !this.controllers.has(job.id));
            if (!next) return;
            void this.start(next.id);
        }
    }

    private async start(id: string) {
        const spec = this.specs.get(id);
        if (!spec) return;
        const controller = new AbortController();
        this.controllers.set(id, controller);
        const report = (progress: Partial<JobProgress>) => {
            const job = this.find(id);
            if (!controller.signal.aborted && job?.status === 'running') {
                this.update(id, { progress: { ...job.progress, ...progress } });
            }
        };
        this.update(id, { status: 'running' });
        report({ label: i18n.t('engine.downloads.progress.starting') });
        try {
            if (controller.signal.aborted) return;
            const outcome = (await spec.run({ signal: controller.signal, report })) ?? null;
            if (controller.signal.aborted) return;
            const progress = this.find(id)?.progress;
            const status = outcomeStatus(outcome);
            this.update(id, {
                status,
                outcome,
                error: status === 'failed' ? (outcome?.firstError ?? null) : null,
                ...(progress
                    ? {
                          progress: {
                              ...progress,
                              fraction: 1,
                              label: i18n.t('engine.downloads.progress.done'),
                              ...IDLE,
                          },
                      }
                    : {}),
            });
        } catch (error) {
            if (controller.signal.aborted) return;
            if (isAbortError(error)) this.update(id, { status: 'cancelled' });
            else this.update(id, { status: 'failed', error: describeDownloadError(error) });
        } finally {
            if (this.controllers.get(id) === controller) this.controllers.delete(id);
            this.pump();
        }
    }
}
