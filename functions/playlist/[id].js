// functions/playlist/[id].js
import { isBotRequest, renderBotMetaResponse, serveSpaFallback } from '../_shared/botMeta.js';
import { fetchWithTidalFallback } from '../_shared/tidalMetaApi.js';

export async function onRequest(context) {
    const { request, params, env } = context;
    const playlistId = params.id;

    if (isBotRequest(request) && playlistId) {
        const { api, result } = await fetchWithTidalFallback(env, async (client) => {
            const data = await client.getPlaylistMetadata(playlistId);
            return data?.playlist || data?.data || data;
        });

        const playlist = result;
        if (playlist && (playlist.title || playlist.name)) {
            try {
                const title = playlist.title || playlist.name;
                const trackCount = playlist.numberOfTracks ?? 0;
                const imageId = playlist.squareImage || playlist.image;
                const imageUrl = imageId
                    ? api.getCoverUrl(imageId, '1080')
                    : 'https://monochrome.st/assets/appicon.png';

                return renderBotMetaResponse({
                    title,
                    description: `Playlist • ${trackCount} Tracks\nListen on Monochrome`,
                    imageUrl,
                    ogType: 'music.playlist',
                    pageUrl: new URL(request.url).href,
                    extraMetaTags: [{ property: 'music:song_count', content: trackCount }],
                });
            } catch (error) {
                console.error(`Error generating meta tags for playlist ${playlistId}:`, error);
            }
        }
    }

    return serveSpaFallback(request, env);
}
