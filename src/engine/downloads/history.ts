import { holdBusy } from '@/lib/busy';
import { uuid } from '@/lib/id';
import type { DownloadJob, DownloadManager } from './manager';

const KEY = 'download-history';
const TAB_KEY = 'download-history-tab';
const MAX_JOBS = 40;

interface Entry {
    tab: string;
    job: DownloadJob;
}

const tabId = (): string => {
    try {
        const id = sessionStorage.getItem(TAB_KEY) ?? uuid();
        sessionStorage.setItem(TAB_KEY, id);
        return id;
    } catch {
        return uuid();
    }
};

const read = (): Entry[] => {
    try {
        const entries: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
        return Array.isArray(entries)
            ? (entries as Entry[]).filter((entry) => entry?.tab && entry.job?.id && entry.job.progress)
            : [];
    } catch {
        return [];
    }
};

const write = (entries: readonly Entry[]): void => {
    try {
        localStorage.setItem(KEY, JSON.stringify(entries.slice(-MAX_JOBS)));
    } catch {
        return;
    }
};

const isActive = ({ status }: DownloadJob): boolean => status === 'queued' || status === 'running';

const signatureOf = (jobs: readonly DownloadJob[]): string => jobs.map((job) => `${job.id}:${job.status}`).join();

export const keepDownloadHistory = (manager: DownloadManager): void => {
    if (typeof localStorage === 'undefined') return;
    const tab = tabId();
    manager.restore(
        read()
            .filter((entry) => entry.tab === tab || !isActive(entry.job))
            .map((entry) => entry.job)
    );
    const seen = new Set(manager.snapshot().map((job) => job.id));
    let signature = signatureOf(manager.snapshot());
    let release: (() => void) | null = null;
    manager.subscribe((jobs) => {
        const next = signatureOf(jobs);
        if (next === signature) return;
        signature = next;
        jobs.forEach((job) => seen.add(job.id));
        write([
            ...read().filter((entry) => !seen.has(entry.job.id)),
            ...jobs.map((job) => ({ tab, job: { ...job, progress: { ...job.progress, tracks: [] } } })),
        ]);
        if (jobs.some(isActive)) release ??= holdBusy();
        else {
            release?.();
            release = null;
        }
    });
};
