export interface LyricsData {
    synced: string | null;
    plain: string | null;
    provider: string;
    ttml?: string | null;
}

export interface LyricWord {
    timeMs: number;
    text: string;
}

export interface LyricLine {
    timeMs: number;
    endMs: number | null;
    text: string;
    agent: string | null;
    words: LyricWord[];
}
