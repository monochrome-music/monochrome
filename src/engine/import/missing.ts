export interface MissingTrack {
    title: string;
    artist: string;
    album?: string;
}

const quote = (value: string | undefined): string => `"${(value ?? '').replace(/"/g, '""')}"`;

export const missingTrackLabel = (track: MissingTrack): string =>
    `${track.artist ? `${track.artist} - ` : ''}${track.title}`;

export const missingTracksText = (playlistName: string, tracks: readonly MissingTrack[]): string =>
    `Missing songs from ${playlistName} import:\n\n${tracks.map(missingTrackLabel).join('\n')}`;

export const missingTracksCsv = (tracks: readonly MissingTrack[]): string =>
    `Artist,Title,Album\n${tracks.map((t) => `${quote(t.artist)},${quote(t.title)},${quote(t.album)}\n`).join('')}`;

export const missingTracksFilename = (playlistName: string): string =>
    `${playlistName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_missing_tracks.csv`;
