import { authSocketUrl, getAuthToken } from '../accounts/config';
import { ConnectLink } from '../connect/link';
import { forgetShared, forgetSharedExcept, saveShared, sharedRevisions } from '../storage/playlists';
import type { Id } from '../types';
import { fetchShared, isGone, listShared } from './api';

const SETTLE_MS = 300;
const REFRESH_EVERY_MS = 60_000;
const PARALLEL = 4;

type LiveMessage = { type: string; id?: Id; rev?: number; error?: string };

let wake: (() => void) | null = null;

export const watchShared = (): void => wake?.();

export const startShared = (account: Id): (() => void) => {
    let stopped = false;
    let running: Promise<void> | null = null;
    let checkedAt = 0;
    const waiting = new Map<Id, ReturnType<typeof setTimeout>>();

    const pull = async (id: Id) => {
        try {
            const doc = await fetchShared(id);
            if (!stopped) await saveShared(doc, account);
        } catch (error) {
            if (isGone(error) && !stopped) await forgetShared(id);
        }
    };

    const link = new ConnectLink(
        { url: () => authSocketUrl('/api/shared/ws') },
        {
            onOpen: () => {
                const token = getAuthToken();
                if (token) link.send('auth', { token });
            },
            onMessage: (message) => onMessage(message as unknown as LiveMessage),
            onReset: () => undefined,
            onDrop: () => undefined,
            onRetry: () => connect(),
        }
    );

    const connect = () => {
        if (stopped) return;
        link.wanted = true;
        if (!link.isOpen) link.open();
    };

    const check = async () => {
        const { playlists: remote } = await listShared();
        if (stopped) return;
        const local = new Map((await sharedRevisions()).map((row) => [row.id, row.rev]));
        const stale = remote.filter(({ id, rev }) => local.get(id) !== rev).map(({ id }) => id);
        for (let i = 0; i < stale.length && !stopped; i += PARALLEL)
            await Promise.all(stale.slice(i, i + PARALLEL).map(pull));
        const listed = new Set(remote.map(({ id }) => id));
        for (const id of local.keys()) if (!stopped && !listed.has(id)) await pull(id);
        checkedAt = Date.now();
        if (remote.length) connect();
    };

    const refresh = (): Promise<void> =>
        (running ??= check()
            .catch(() => undefined)
            .finally(() => {
                running = null;
            }));

    const onMessage = ({ type, id, rev = 0, error }: LiveMessage) => {
        if (type === 'ready') void refresh();
        else if (type === 'removed' && id) void forgetShared(id);
        else if (type === 'error' && error === 'unauthorized') {
            link.wanted = false;
            link.close();
        } else if (type === 'changed' && id) {
            clearTimeout(waiting.get(id));
            waiting.set(
                id,
                setTimeout(() => {
                    waiting.delete(id);
                    void sharedRevisions().then((rows) => {
                        const known = rows.find((row) => row.id === id);
                        if (!stopped && (!known || known.rev < rev)) return pull(id);
                    });
                }, SETTLE_MS)
            );
        }
    };

    const onVisible = () => {
        if (document.visibilityState === 'visible' && Date.now() - checkedAt > REFRESH_EVERY_MS) void refresh();
    };
    const onOnline = () => void refresh();

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    wake = connect;
    void forgetSharedExcept(account).then(refresh);

    return () => {
        stopped = true;
        wake = null;
        link.wanted = false;
        link.close();
        waiting.forEach((timer) => clearTimeout(timer));
        document.removeEventListener('visibilitychange', onVisible);
        window.removeEventListener('online', onOnline);
    };
};
