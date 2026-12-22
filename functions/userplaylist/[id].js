// functions/userplaylist/[id].js
import { isBotRequest, renderBotMetaResponse, sanitizeHttpUrl, serveSpaFallback } from '../_shared/botMeta.js';
import { getTidalCoverUrl } from '../_shared/tidalMetaApi.js';
import { fetchUpstream } from '../_shared/upstream.js';

function safeParseTracks(tracksData) {
    if (!tracksData) return [];
    if (Array.isArray(tracksData)) return tracksData;
    if (typeof tracksData === 'string') {
        try {
            return JSON.parse(tracksData);
        } catch {
            return [];
        }
    }
    return [];
}

function parseDuration(durationStr) {
    if (!durationStr || durationStr === 'N/A' || typeof durationStr !== 'string') return 0;
    const parts = durationStr.split(':');
    if (parts.length === 2) return parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
    if (parts.length === 3) return parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60 + parseInt(parts[2], 10);
    return 0;
}

function calculatePlaylistDuration(tracks) {
    let totalSeconds = 0;
    for (const track of tracks) {
        const duration = track.duration || track.durationSeconds || 0;
        if (typeof duration === 'number') totalSeconds += duration;
        else if (typeof duration === 'string') totalSeconds += parseDuration(duration);
    }
    return totalSeconds;
}

function formatDuration(seconds) {
    if (!seconds || seconds <= 0) return '0 min';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours} hr ${minutes} min` : `${minutes} min`;
}

export async function onRequest(context) {
    const { request, params, env } = context;
    const playlistId = params.id;

    if (isBotRequest(request) && playlistId) {
        try {
            const authServerUrl = env?.AUTH_SERVER_URL;
            if (!authServerUrl) {
                throw new Error('Missing AUTH_SERVER_URL configuration');
            }

            const apiUrl = `${authServerUrl}/api/public/playlists/${encodeURIComponent(playlistId)}`;
            const response = await fetchUpstream(apiUrl);
            if (!response.ok) throw new Error(`Auth server error: ${response.status}`);

            const record = await response.json();
            if (record) {
                const title = record.name || 'Untitled Playlist';
                const tracks = safeParseTracks(record.tracks).map((track) => ({
                    duration: track.duration,
                    durationSeconds: track.durationSeconds,
                    ...(track.metadata || {}),
                    id: track.item_id,
                    type: track.item_type,
                }));
                const trackCount = tracks.length;
                const durationStr = formatDuration(calculatePlaylistDuration(tracks));

                let imageUrl = sanitizeHttpUrl(record.cover_url);
                if (!imageUrl && tracks.length > 0) {
                    const firstCover = tracks.find((t) => t.album?.cover)?.album?.cover;
                    if (firstCover) imageUrl = getTidalCoverUrl(firstCover, '1080');
                }
                if (!imageUrl) imageUrl = 'https://monochrome.st/assets/appicon.png';

                return renderBotMetaResponse({
                    title,
                    description: `Playlist • ${trackCount} Tracks • ${durationStr}\nListen on Monochrome`,
                    imageUrl,
                    ogType: 'music.playlist',
                    pageUrl: new URL(request.url).href,
                    extraMetaTags: [{ property: 'music:song_count', content: trackCount }],
                });
            }
        } catch (error) {
            console.error(`Error for user playlist ${playlistId}:`, error);
        }
    }

    return serveSpaFallback(request, env);
}
