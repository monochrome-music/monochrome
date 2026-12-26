// functions/unreleased/[sheetId].js
import { escapeHtml, isBotRequest, renderBotMetaResponse, serveSpaFallback } from '../_shared/botMeta.js';
import { ASSETS_BASE_URL, getSheetId, loadArtistsData, normalizeArtistName } from '../_shared/trackerCsv.js';

export async function onRequest(context) {
    const { request, params, env } = context;
    const sheetId = params.sheetId;

    if (isBotRequest(request) && sheetId) {
        try {
            const artists = await loadArtistsData();
            const artist = artists.find((a) => getSheetId(a.url) === sheetId);

            if (artist && artist.name) {
                const normalizedName = normalizeArtistName(artist.name);
                const imageUrl = `${ASSETS_BASE_URL}/jpg/${normalizedName}.jpg`;
                const title = `${artist.name} | Unreleased`;
                const description = `Stream unreleased music by ${artist.name} on Monochrome`;
                const bodyHtml = `
                    <h1>${escapeHtml(artist.name)}</h1>
                    <p>${escapeHtml(description)}</p>
                    <picture>
                        <source srcset="${escapeHtml(`${ASSETS_BASE_URL}/jxl/${normalizedName}.jxl`)}" type="image/jxl">
                        <source srcset="${escapeHtml(`${ASSETS_BASE_URL}/webp/${normalizedName}.webp`)}" type="image/webp">
                        <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(artist.name)}">
                    </picture>
                `.trim();

                return renderBotMetaResponse({
                    title,
                    description,
                    imageUrl,
                    ogType: 'profile',
                    pageUrl: new URL(request.url).href,
                    bodyHtml,
                });
            }
        } catch (error) {
            console.error(`Error generating meta tags for unreleased artist ${sheetId}:`, error);
        }
    }

    return serveSpaFallback(request, env);
}
