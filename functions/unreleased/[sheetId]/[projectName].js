// functions/unreleased/[sheetId]/[projectName].js
import { isBotRequest, renderBotMetaResponse, sanitizeHttpUrl, serveSpaFallback } from '../../_shared/botMeta.js';
import { getSheetId, loadArtistsData } from '../../_shared/trackerCsv.js';
import { fetchUpstream } from '../../_shared/upstream.js';

const TRACKER_API_BASE = 'https://trackerapi.artistgrid.cx/sh/';

async function fetchTrackerData(sheetId) {
    try {
        const response = await fetchUpstream(`${TRACKER_API_BASE}${encodeURIComponent(sheetId)}/`);
        if (!response.ok) return null;
        return await response.json();
    } catch (e) {
        console.warn(`Failed to fetch tracker data for ${sheetId}`, e);
        return null;
    }
}

export async function onRequest(context) {
    const { request, params, env } = context;
    const sheetId = params.sheetId;
    let projectName = null;
    if (params.projectName) {
        try {
            projectName = decodeURIComponent(params.projectName);
        } catch {
            return serveSpaFallback(request, env);
        }
    }

    if (isBotRequest(request) && sheetId && projectName) {
        try {
            const artists = await loadArtistsData();
            const artist = artists.find((a) => getSheetId(a.url) === sheetId);
            const trackerData = await fetchTrackerData(sheetId);

            if (artist && artist.name && trackerData && trackerData.eras) {
                const era = trackerData.eras.find((e) => e.name === projectName);
                const imageUrl = sanitizeHttpUrl(era?.cover_art) || 'https://monochrome.st/assets/appicon.png';
                return renderBotMetaResponse({
                    title: `${projectName} - ${artist.name}`,
                    description: `Stream ${projectName} by ${artist.name} on Monochrome`,
                    imageUrl,
                    ogType: 'music.album',
                    pageUrl: new URL(request.url).href,
                });
            }
        } catch (error) {
            console.error(`Error generating meta tags for unreleased project ${sheetId}/${projectName}:`, error);
        }
    }

    return serveSpaFallback(request, env);
}
