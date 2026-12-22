import { beforeEach, describe, expect, it } from 'vitest';
import { isBusy } from '@/lib/busy';
import { keepDownloadHistory } from './history';
import { DownloadManager } from './manager';

const pending = (key: string) => {
    let finish = () => {};
    const done = new Promise<void>((resolve) => (finish = resolve));
    return { spec: { key, kind: 'track' as const, title: key, run: () => done }, finish: () => finish() };
};

describe('download history', () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    it('brings an interrupted job back as failed after a reload', () => {
        const before = new DownloadManager();
        keepDownloadHistory(before);
        const job = pending('mix');
        before.enqueue(job.spec as never);
        expect(isBusy()).toBe(true);
        const after = new DownloadManager();
        keepDownloadHistory(after);
        expect(after.snapshot()).toMatchObject([{ title: 'mix', status: 'failed' }]);
        expect(after.snapshot()[0]?.error).toMatch(/Interrupted/);
        job.finish();
    });
});
