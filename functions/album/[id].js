// functions/album/[id].js
import { escapeHtml, isBotRequest, renderBotMetaResponse, serveSpaFallback } from '../_shared/botMeta.js';
import { fetchWithTidalFallback, isBlockedCopyright } from '../_shared/tidalMetaApi.js';

export async function onRequest(context) {
    const { request, params, env } = context;
    const albumId = params.id;

    if (isBotRequest(request) && albumId) {
        let tracks = [];
        const { api, result } = await fetchWithTidalFallback(env, async (client) => {
            const data = await client.getAlbumMetadata(albumId);
            if (data?.data || data?.album) {
                const albumData = data.data || data.album || data;
                tracks = albumData.items || data.tracks || [];
                return albumData;
            }
            return data;
        });

        const album = result;
        if (album && isBlockedCopyright(album.copyright)) {
            return new Response('This content was removed due to a DMCA notice.', { status: 200 });
        }

        if (album && (album.title || album.name)) {
            try {
                const title = album.title || album.name;
                const artist = album.artist?.name || 'Unknown Artist';
                const parsedYear = album.releaseDate ? new Date(album.releaseDate).getFullYear() : NaN;
                const year = Number.isFinite(parsedYear) ? String(parsedYear) : '';
                const trackCount = album.numberOfTracks || tracks.length;
                const summary = [`Album by ${artist}`, year, `${trackCount} Tracks`].filter(Boolean).join(' • ');
                const description = `${summary}\nListen on Monochrome`;
                const imageUrl = album.cover
                    ? api.getCoverUrl(album.cover, '1280')
                    : 'https://monochrome.st/assets/appicon.png';

                return renderBotMetaResponse({
                    title: `${title} by ${artist}`,
                    ogTitle: title,
                    description,
                    imageUrl,
                    ogType: 'music.album',
                    pageUrl: request.url,
                    schema: {
                        '@context': 'https://schema.org',
                        '@type': 'MusicAlbum',
                        name: title,
                        image: imageUrl,
                        numTracks: trackCount,
                        datePublished: album.releaseDate || undefined,
                        byArtist: { '@type': 'MusicGroup', name: artist },
                        track: tracks.map((entry) => ({
                            '@type': 'MusicRecording',
                            name: (entry.item || entry).title,
                        })),
                    },
                    bodyHtml: `<h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(summary)}</p>
    <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(`${title} Cover`)}">
    <ol>${tracks.map((entry) => `<li>${escapeHtml((entry.item || entry).title)}</li>`).join('')}</ol>`,
                    extraMetaTags: [
                        { property: 'music:musician', content: artist },
                        { property: 'music:release_date', content: album.releaseDate || '' },
                    ],
                });
            } catch (error) {
                console.error(`Error generating meta tags for album ${albumId}:`, error);
            }
        }
    }

    return serveSpaFallback(request, env);
}
