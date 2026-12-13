import { readJson, writeJson } from '@/engine/storage/local';
import { emptyListeningData, trimListeningData, type ListeningData } from './data';

const KEY = 'monochrome-listening-data';

let cache: ListeningData | null = null;

export const getListeningData = (): ListeningData => (cache ??= readJson(KEY, emptyListeningData()));

export const updateListeningData = (update: (data: ListeningData) => void): void => {
    const data = getListeningData();
    update(data);
    cache = trimListeningData(data);
    writeJson(KEY, cache);
};
