// functions/artist/[id].js
import { isBotRequest, renderBotMetaResponse, serveSpaFallback } from '../_shared/botMeta.js';
import { fetchWithTidalFallback } from '../_shared/tidalMetaApi.js';

export async function onRequest(context) {
    const { request, params, env } = context;
    const artistId = params.id;

    if (isBotRequest(request) && artistId) {
        const { api, result } = await fetchWithTidalFallback(env, async (client) => {
            const data = await client.getArtistMetadata(artistId);
            return data?.artist || data?.data || data;
        });

        const artist = result;
        if (artist && (artist.name || artist.title)) {
            try {
                const name = artist.name || artist.title;
                const imageUrl = artist.picture
                    ? api.getArtistPictureUrl(artist.picture, '750')
                    : 'https://monochrome.st/assets/appicon.png';

                return renderBotMetaResponse({
                    title: name,
                    description: `Listen to ${name} on Monochrome: popular songs, albums, EPs, singles, and similar artists.`,
                    imageUrl,
                    ogType: 'profile',
                    pageUrl: request.url,
                    schema: { '@context': 'https://schema.org', '@type': 'MusicGroup', name, image: imageUrl },
                });
            } catch (error) {
                console.error(`Error generating meta tags for artist ${artistId}:`, error);
            }
        }
    }

    return serveSpaFallback(request, env);
}
