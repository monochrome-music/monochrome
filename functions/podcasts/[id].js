// functions/podcasts/[id].js
import { isBotRequest, renderBotMetaResponse, sanitizeHttpUrl, serveSpaFallback } from '../_shared/botMeta.js';
import { fetchUpstream } from '../_shared/upstream.js';

const PODCASTINDEX_API_BASE = 'https://api.podcastindex.org/api/1.0';

async function sha1Hex(str) {
    const data = new TextEncoder().encode(str);
    const hashBuffer = await crypto.subtle.digest('SHA-1', data);
    return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

async function getAuthHeaders(apiKey, apiSecret) {
    const apiHeaderTime = Math.floor(Date.now() / 1000).toString();
    const authHeader = await sha1Hex(apiKey + apiSecret + apiHeaderTime);
    return {
        'User-Agent': 'MonochromeMusic/1.0',
        'X-Auth-Key': apiKey,
        'X-Auth-Date': apiHeaderTime,
        Authorization: authHeader,
    };
}

export async function onRequest(context) {
    const { request, params, env } = context;
    const podcastId = params.id;
    const apiKey = env?.PODCASTINDEX_API_KEY;
    const apiSecret = env?.PODCASTINDEX_API_SECRET;

    if (isBotRequest(request) && podcastId && apiKey && apiSecret) {
        try {
            const headers = await getAuthHeaders(apiKey, apiSecret);
            const response = await fetchUpstream(
                `${PODCASTINDEX_API_BASE}/podcasts/byfeedid?id=${encodeURIComponent(podcastId)}&pretty`,
                { method: 'GET', headers }
            );
            if (!response.ok) throw new Error(`PodcastIndex error: ${response.status}`);

            const data = await response.json();
            const feed = data.status === 'true' && data.feed ? data.feed : null;

            if (feed && feed.title) {
                const author = feed.author || feed.ownerName || '';
                const episodeCount = feed.episodeCount || 0;
                const description = author
                    ? `Podcast by ${author} • ${episodeCount} Episodes\nListen on Monochrome`
                    : `Podcast • ${episodeCount} Episodes\nListen on Monochrome`;

                return renderBotMetaResponse({
                    title: feed.title,
                    description,
                    imageUrl: sanitizeHttpUrl(feed.image || feed.artwork) || 'https://monochrome.st/assets/appicon.png',
                    ogType: 'website',
                    pageUrl: new URL(request.url).href,
                });
            }
        } catch (error) {
            console.error(`Error for podcast ${podcastId}:`, error);
        }
    }

    return serveSpaFallback(request, env);
}
