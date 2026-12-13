import { ascii, type ReadBytes } from './bytes';
import { readFlacTags } from './flac';
import { id3Size, parseId3 } from './id3';
import { mpegDuration } from './mpeg';
import { emptyTags, type LocalTags } from './types';

const PROBE = 8192;

export const readTags = async (read: ReadBytes, size: number, mpeg: boolean): Promise<LocalTags> => {
    const head = await read(0, 10);
    const tagSize = id3Size(head);
    const magic = ascii(await read(tagSize, 4));
    if (magic === 'fLaC') return readFlacTags(read, tagSize);
    const tags = tagSize ? parseId3(await read(0, tagSize)) : emptyTags();
    if (mpeg && !tags.duration) tags.duration = mpegDuration(await read(tagSize, PROBE), tagSize, size);
    return tags;
};
