export interface RawCopyright {
    text?: string;
    type?: string;
}

export interface RawArtistRef {
    artistId?: string;
    id?: string;
    name?: string;
    displayName?: string;
}

export interface RawTrack {
    id?: string;
    trackId?: string;
    title?: string;
    version?: string;
    artistIds?: string[];
    artistNames?: string[];
    artists?: RawArtistRef[];
    albumTitle?: string;
    releaseTitle?: string;
    releaseId?: string;
    artwork?: string;
    cover?: string;
    releaseDate?: string;
    label?: string;
    copyright?: string;
    copyrights?: RawCopyright[];
    duration?: number;
    explicit?: boolean;
    isrc?: string;
    trackNumber?: number;
    discNumber?: number;
    playable?: boolean;
    recordingId?: string;
}

export interface RawRelease {
    id?: string;
    releaseId?: string;
    title?: string;
    artistIds?: string[];
    artistNames?: string[];
    artists?: RawArtistRef[];
    artwork?: string;
    cover?: string;
    explicit?: boolean;
    releaseDate?: string;
    trackCount?: number;
    releaseType?: string;
    upc?: string;
    gtin?: string;
    label?: string;
    copyrights?: RawCopyright[];
    description?: string;
    tracks?: RawTrack[];
}

export interface RawArtist {
    id?: string;
    artistId?: string;
    name?: string;
    displayName?: string;
    avatar?: string;
    picture?: string;
    banner?: string;
    bio?: string;
    biography?: string;
    genres?: string[];
}

export interface RawArtistPage extends RawArtist {
    albums?: RawRelease[];
    singles?: RawRelease[];
    compilations?: RawRelease[];
    latestRelease?: RawRelease;
    topTracks?: RawTrack[];
    partial?: boolean;
}

export interface RawSearch {
    tracks?: RawTrack[];
    releases?: RawRelease[];
    artists?: RawArtist[];
}
