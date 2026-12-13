export interface LocalCover {
    data: Uint8Array<ArrayBuffer>;
    mime: string;
}

export interface LocalTags {
    title: string | null;
    artists: string[];
    album: string | null;
    albumArtist: string | null;
    date: string | null;
    trackNumber: number;
    discNumber: number;
    isrc: string | null;
    duration: number;
    cover: LocalCover | null;
}

export const emptyTags = (): LocalTags => ({
    title: null,
    artists: [],
    album: null,
    albumArtist: null,
    date: null,
    trackNumber: 0,
    discNumber: 0,
    isrc: null,
    duration: 0,
    cover: null,
});

export const splitArtists = (values: readonly string[]): string[] =>
    values
        .flatMap((value) => value.split(';'))
        .map((name) => name.trim())
        .filter(Boolean);

export const leadingNumber = (value: string | null): number => parseInt(value ?? '', 10) || 0;
