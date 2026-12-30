import type { SourceKey } from './api/source-choice';
import type { Quality } from '@/lib/quality';

export type { Quality };

export type Id = string;

export type Unsubscribe = () => void;

export interface Copyright {
    text: string;
    type?: string;
}

export interface ArtistRef {
    id: Id;
    name: string;
    picture?: string | null;
}

export interface AlbumRef {
    id: Id;
    title: string;
    cover: string | null;
    releaseDate: string | null;
    label: string | null;
    copyright: string | null;
}

export interface TrackerInfo {
    sheetId: string;
    artistName: string;
    era: string;
    timeline: string;
    description: string;
    sourceUrl: string;
    category: string;
    quality: string;
    availableLength: string;
}

export type TrackSource =
    | { type: 'catalog' }
    | { type: 'tracker'; audioUrl: string | null; tracker: TrackerInfo }
    | { type: 'podcast'; audioUrl: string; mimeType: string; feedId: Id; publishedAt: number }
    | { type: 'local'; audioUrl: string; probe?: StreamProbe };

export interface Track {
    kind: 'track';
    id: Id;
    title: string;
    version: string | null;
    duration: number;
    explicit: boolean;
    isrc: string | null;
    artist: ArtistRef;
    artists: ArtistRef[];
    album: AlbumRef | null;
    trackNumber: number;
    discNumber: number;
    unavailable: boolean;
    audioQuality: Quality;
    recordingId: string | null;
    copyrights: Copyright[];
    source: TrackSource;
    addedAt?: number;
}

type AlbumType = 'ALBUM' | 'SINGLE' | 'EP' | 'COMPILATION' | (string & {});

export interface Album {
    kind: 'album';
    id: Id;
    title: string;
    artist: ArtistRef;
    artists: ArtistRef[];
    cover: string | null;
    explicit: boolean;
    releaseDate: string | null;
    numberOfTracks: number;
    type: AlbumType;
    upc: string | null;
    label: string | null;
    copyright: string | null;
    copyrights: Copyright[];
    description: string | null;
}

export interface AlbumPage {
    album: Album;
    tracks: Track[];
}

export interface Artist {
    kind: 'artist';
    id: Id;
    name: string;
    picture: string | null;
    banner: string | null;
    biography: string | null;
    genres: string[];
}

export interface ArtistPage {
    artist: Artist;
    topTracks: Track[];
    albums: Album[];
    eps: Album[];
    compilations: Album[];
    latestRelease: Album | null;
    partial?: boolean;
}

export interface Playlist {
    kind: 'playlist';
    id: Id;
    title: string;
    description: string | null;
    image: string | null;
    numberOfTracks: number;
    creator: string | null;
}

export interface Mix {
    kind: 'mix';
    id: Id;
    title: string;
    subTitle: string | null;
    description: string | null;
    mixType: string | null;
    cover: string | null;
}

export interface Video {
    kind: 'video';
    id: Id;
    title: string;
    duration: number;
    image: string | null;
    artist: ArtistRef | null;
    artists: ArtistRef[];
}

export type SmartField =
    | 'liked'
    | 'artist'
    | 'album'
    | 'title'
    | 'year'
    | 'playCount'
    | 'skipCount'
    | 'likedAt'
    | 'lastPlayed'
    | 'lastSkipped';

export type SmartOp = 'is' | 'isNot' | 'contains' | 'notContains' | 'atLeast' | 'atMost' | 'inLast' | 'notInLast';

export type SmartSort =
    | 'recentlyLiked'
    | 'mostPlayed'
    | 'leastPlayed'
    | 'recentlyPlayed'
    | 'leastRecentlyPlayed'
    | 'newest'
    | 'oldest'
    | 'title'
    | 'artist'
    | 'random';

export interface SmartRule {
    field: SmartField;
    op: SmartOp;
    value: string;
}

export interface SmartRules {
    match: 'all' | 'any';
    rules: SmartRule[];
    sort: SmartSort;
    limit: number | null;
}

export interface PlaylistMember {
    id: Id;
    owner: boolean;
    you: boolean;
    name: string | null;
    username: string | null;
    avatar: string | null;
}

export interface SharedInfo {
    account: Id;
    owner: boolean;
    rev: number;
    invite: string | null;
    members: PlaylistMember[];
    addedBy: Record<Id, Id>;
}

export type LinkService = 'spotify' | 'apple' | 'youtube' | 'deezer' | 'tidal';

export interface PlaylistLink {
    url: string;
    service: LinkService;
    seen: string;
    missed: string;
}

export interface UserPlaylist {
    id: Id;
    name: string;
    description: string;
    cover: string | null;
    tracks: Track[];
    createdAt: number;
    updatedAt: number;
    numberOfTracks: number;
    images: string[];
    isPublic: boolean;
    smart?: SmartRules;
    shared?: SharedInfo;
    link?: PlaylistLink;
}

export type FolderKind = 'playlist' | 'album';

export interface UserFolder {
    id: Id;
    name: string;
    cover: string | null;
    kind?: FolderKind;
    playlists: Id[];
    albums?: Id[];
    createdAt: number;
    updatedAt: number;
}

export interface SearchResults {
    tracks: Track[];
    albums: Album[];
    artists: Artist[];
}

export interface Podcast {
    kind: 'podcast';
    id: Id;
    guid: string;
    title: string;
    author: string;
    description: string;
    image: string | null;
    link: string;
    feedUrl: string;
    language: string;
    categories: Record<string, string>;
    explicit: boolean;
    episodeCount: number;
    newestEpisodeAt: number | null;
}

export interface Episode {
    kind: 'episode';
    id: Id;
    title: string;
    description: string;
    link: string;
    guid: string;
    publishedAt: number;
    audioUrl: string;
    mimeType: string;
    sizeBytes: number;
    duration: number;
    explicit: boolean;
    episode: number | null;
    season: number | null;
    episodeType: string;
    image: string | null;
    feedId: Id;
    feedTitle: string;
    feedImage: string | null;
}

export interface Page<T> {
    items: T[];
    total: number;
    hasMore: boolean;
}

export type ProfilePrivacy = 'public' | 'private';

export interface Profile {
    username: string;
    displayName: string;
    avatarUrl: string | null;
    banner: string | null;
    status: string;
    about: string;
    website: string;
    privacy: { playlists: ProfilePrivacy; lastfm: ProfilePrivacy };
    lastfmUsername: string | null;
    librefmUsername: string | null;
    sonosphereUsername: string | null;
    favoriteAlbums: Album[];
}

export interface PublicProfile extends Profile {
    playlists: UserPlaylist[];
}

export interface AuthUser {
    id: Id;
    name: string;
    email: string | null;
    image: string | null;
}

export type FavoriteKind = 'track' | 'album' | 'artist' | 'playlist' | 'mix' | 'video';

export interface FavoriteItems {
    track: Track;
    album: Album;
    artist: Artist;
    playlist: Playlist;
    mix: Mix;
    video: Video;
}

export type Favorite<K extends FavoriteKind = FavoriteKind> = FavoriteItems[K] & { addedAt: number };

export interface HistoryEntry {
    track: Track;
    timestamp: number;
}

type PinnedType = 'album' | 'artist' | 'playlist' | 'user-playlist';

export interface PinnedItem {
    id: Id;
    type: PinnedType;
    name: string;
    cover: string | null;
    images: string[];
    href: string;
    pinnedAt: number;
}

export interface RecentActivity {
    artists: Artist[];
    albums: Album[];
    playlists: (Playlist | UserPlaylist)[];
    mixes: Mix[];
}

export interface ListenDescriptor {
    url: string;
    sourceUrl: string;
    listenId: Id;
    attempt: number;
    rid: string | null;
    source: string | null;
    only: SourceKey | null;
    qualityRequested: Quality;
    quality: Quality;
    playbackType: 'direct';
}

export interface StreamProbe {
    codec: 'flac' | 'aac' | 'mp3' | 'ogg';
    lossless: boolean;
    sampleRateHz: number | null;
    bitDepth: number | null;
    channels: number | null;
    bitrateKbps: number | null;
    source: string | null;
}
