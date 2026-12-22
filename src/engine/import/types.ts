export interface ImportProgress {
    current: number;
    total: number;
    label: string;
    detail: string;
}

export type ProgressHandler = (progress: ImportProgress) => void;

export interface PlaylistEntry {
    title: string;
    artist: string;
    album: string;
}

export interface MissingItem {
    type: 'track' | 'album' | 'artist';
    title: string;
    artist: string;
    album?: string;
    isrc?: string;
}

export interface ImportOptions {
    signal?: AbortSignal;
    retryDelayMs?: number;
    strictArtistMatch?: boolean;
    strictAlbumMatch?: boolean;
}
