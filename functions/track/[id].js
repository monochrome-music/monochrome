// functions/track/[id].js
import {
    escapeHtml,
    isBotRequest,
    renderBotMetaResponse,
    sanitizeHttpUrl,
    serveSpaFallback,
} from '../_shared/botMeta.js';
import { fetchWithTidalFallback, isBlockedCopyright } from '../_shared/tidalMetaApi.js';

function getTrackTitle(track, { fallback = 'Unknown Title' } = {}) {
    if (!track?.title) return fallback;
    return track.version ? `${track.title} (${track.version})` : track.title;
}

function getTrackArtists(track = {}, { fallback = 'Unknown Artist' } = {}) {
    if (track?.artists?.length) {
        return (
            track.artists
                .map((artist) => artist?.name)
                .filter(Boolean)
                .join(', ') || fallback
        );
    }
    return fallback;
}

export async function onRequest(context) {
    const { request, params, env } = context;
    const trackId = params.id;

    if (isBotRequest(request) && trackId) {
        const { api, result: track } = await fetchWithTidalFallback(env, (client) => client.getTrackMetadata(trackId));

        if (track && isBlockedCopyright(track.copyright)) {
            return new Response('This content was removed due to a DMCA notice.', { status: 200 });
        }

        if (track) {
            try {
                const title = getTrackTitle(track);
                const artist = getTrackArtists(track);
                const albumTitle = track.album?.title || 'Monochrome';
                const description = `Listen to ${title} by ${artist}, from ${albumTitle}.`;
                const imageUrl = track.album?.cover
                    ? api.getCoverUrl(track.album.cover, '1280')
                    : 'https://monochrome.st/assets/appicon.png';

                const rawAudioUrl = track.previewUrl || track.previewURL;
                let audioUrl = sanitizeHttpUrl(rawAudioUrl);
                if (!audioUrl && api) {
                    try {
                        audioUrl = sanitizeHttpUrl(await api.getStreamUrl(trackId));
                    } catch (e) {
                        console.error('Failed to fetch stream fallback:', e);
                    }
                }

                const extraMetaTags = [
                    { property: 'music:duration', content: track.duration },
                    { property: 'music:album', content: track.album?.title },
                    { property: 'music:musician', content: artist },
                ];
                if (audioUrl) {
                    extraMetaTags.push(
                        { property: 'og:audio', content: audioUrl },
                        { property: 'og:audio:type', content: 'audio/mp4' },
                        { property: 'og:video', content: audioUrl },
                        { property: 'og:video:type', content: 'audio/mp4' }
                    );
                }

                return renderBotMetaResponse({
                    title: `${title} by ${artist}`,
                    ogTitle: title,
                    description,
                    imageUrl,
                    ogType: 'music.song',
                    pageUrl: request.url,
                    schema: {
                        '@context': 'https://schema.org',
                        '@type': 'MusicRecording',
                        name: title,
                        image: imageUrl,
                        duration: track.duration ? `PT${Math.round(track.duration)}S` : undefined,
                        byArtist: { '@type': 'MusicGroup', name: artist },
                        inAlbum: track.album?.title ? { '@type': 'MusicAlbum', name: track.album.title } : undefined,
                    },
                    extraMetaTags,
                    bodyHtml: `<h1>${escapeHtml(title)}</h1>\n    <p>By ${escapeHtml(artist)}, from ${escapeHtml(albumTitle)}.</p>`,
                });
            } catch (error) {
                console.error(`Error generating meta tags for track ${trackId}:`, error);
            }
        }
    }

    return serveSpaFallback(request, env);
}
