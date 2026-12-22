import { parseStreamHead } from '@/engine/api/probe';
import type { StreamProbe, Track } from '@/engine/types';
import { blobReader } from './bytes';
import { readTags } from './tags';

const AUDIO = /\.(flac|mp3|m4a|wav|ogg)$/i;
const LOSSLESS = /\.(flac|wav)$/i;
const PROBE_BYTES = 42;

const probeDuration = (url: string): Promise<number> =>
    new Promise((resolve) => {
        const audio = new Audio();
        const done = (value: number) => {
            clearTimeout(timer);
            audio.removeAttribute('src');
            resolve(Number.isFinite(value) ? value : 0);
        };
        const timer = setTimeout(() => done(0), 5000);
        audio.preload = 'metadata';
        audio.onloadedmetadata = () => done(audio.duration);
        audio.onerror = () => done(0);
        audio.src = url;
    });

export const losslessProbe = async (file: Blob): Promise<StreamProbe | undefined> => {
    const probe = parseStreamHead(new Uint8Array(await file.slice(0, PROBE_BYTES).arrayBuffer()));
    return probe?.lossless ? probe : undefined;
};

export const fileToTrack = async (file: File, path: string): Promise<Track> => {
    const tags = await readTags(blobReader(file), file.size, /\.mp3$/i.test(file.name)).catch(() => null);
    const probe = await losslessProbe(file).catch(() => undefined);
    const audioUrl = URL.createObjectURL(file);
    const cover = tags?.cover ? URL.createObjectURL(new Blob([tags.cover.data], { type: tags.cover.mime })) : null;
    const artists = (tags?.artists.length ? tags.artists : ['Unknown Artist']).map((name) => ({ id: '', name }));
    return {
        kind: 'track',
        id: `local-${path}`,
        title: tags?.title || file.name.replace(/\.[^/.]+$/, ''),
        version: null,
        duration: tags?.duration || (await probeDuration(audioUrl)),
        explicit: false,
        isrc: tags?.isrc ?? null,
        artist: artists[0] ?? { id: '', name: 'Unknown Artist' },
        artists,
        album: {
            id: '',
            title: tags?.album || 'Unknown Album',
            cover,
            releaseDate: tags?.date ?? null,
            label: null,
            copyright: null,
        },
        trackNumber: tags?.trackNumber ?? 0,
        discNumber: tags?.discNumber ?? 0,
        unavailable: false,
        audioQuality: LOSSLESS.test(file.name) ? 'LOSSLESS' : 'HIGH',
        recordingId: null,
        copyrights: [],
        source: { type: 'local', audioUrl, ...(probe && { probe }) },
    };
};

export async function* walkAudioFiles(
    directory: FileSystemDirectoryHandle,
    prefix = ''
): AsyncGenerator<{ file: File; path: string }> {
    for await (const entry of directory.values()) {
        const path = `${prefix}${entry.name}`;
        if (entry.kind === 'directory') yield* walkAudioFiles(entry, `${path}/`);
        else if (AUDIO.test(entry.name)) yield { file: await entry.getFile(), path };
    }
}

export const releaseTrack = (track: Track): void => {
    if (track.source.type === 'local') URL.revokeObjectURL(track.source.audioUrl);
    if (track.album?.cover?.startsWith('blob:')) URL.revokeObjectURL(track.album.cover);
};
