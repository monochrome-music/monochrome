import { readJson, writeString } from '../storage/local';
import type { CloudLibrary, CloudRecord } from './cloud';

type Section = keyof CloudLibrary | 'userPlaylists' | 'userFolders';

interface Known {
    user: string;
    ids: Partial<Record<Section, string[]>>;
}

export type Removed = (key: string) => boolean;

const KEY = 'monochrome-sync-known';

const sections = (record: CloudRecord): Record<Section, object> => ({
    ...record.library,
    userPlaylists: record.userPlaylists,
    userFolders: record.userFolders,
});

export const forgetKnown = (): void => writeString(KEY, null);

export const rememberKnown = (record: CloudRecord): void => {
    forgetKnown();
    if (!record.appUserId) return;
    const ids = Object.fromEntries(
        Object.entries(sections(record)).map(([section, items]) => [section, Object.keys(items)])
    );
    writeString(KEY, JSON.stringify({ user: record.appUserId, ids } satisfies Known));
};

export const isRemoved = (cloud: CloudRecord): ((section: Section) => Removed) => {
    const known = readJson<Known | null>(KEY, null);
    if (!known?.ids || !cloud.appUserId || known.user !== cloud.appUserId) return () => () => false;
    const current = sections(cloud);
    if (Object.values(current).every((items) => !Object.keys(items).length)) return () => () => false;
    return (section) => {
        const ids = new Set(known.ids[section]);
        return (key) => ids.has(key) && !(key in current[section]);
    };
};
