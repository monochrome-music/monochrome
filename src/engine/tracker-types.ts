import type { Track } from './types';

export interface TrackerArtist {
    name: string;
    sheetId: string;
    credit: string;
    linksWork: boolean;
    updated: boolean;
    best: boolean;
    image: string;
}

export interface TrackerEra {
    name: string;
    aliases: string[];
    cover: string | null;
    description: string;
    timeline: string;
    tracks: Track[];
}

export interface TrackerProject {
    artist: TrackerArtist;
    eras: TrackerEra[];
    lastUpdated: string | null;
}
