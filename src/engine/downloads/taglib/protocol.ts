export interface TagCover {
    data: Uint8Array<ArrayBuffer>;
    type: string;
}

export interface TagData {
    title?: string;
    artists?: readonly string[];
    writeArtistsSeparately?: boolean;
    albumTitle?: string;
    albumArtist?: string;
    trackNumber?: number;
    totalTracks?: number;
    discNumber?: number;
    totalDiscs?: number;
    releaseDate?: string;
    copyright?: string;
    isrc?: string;
    upc?: string;
    explicit?: boolean;
    lyrics?: string;
    cover?: TagCover;
    extra?: Readonly<Record<string, string>>;
}

export interface TagLibRequest {
    id: number;
    type: 'write';
    blob: Blob;
    tags: TagData;
}

export type TagLibResponse = { id: number } & ({ type: 'write'; blob: Blob } | { type: 'error'; message: string });
