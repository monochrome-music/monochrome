// functions/user/@[username].js
import {
    escapeHtml,
    isBotRequest,
    renderBotMetaResponse,
    sanitizeHttpUrl,
    serveSpaFallback,
} from '../_shared/botMeta.js';
import { fetchUpstream } from '../_shared/upstream.js';

export async function onRequest(context) {
    const { request, params, env } = context;
    const username = params.username;

    if (isBotRequest(request) && username) {
        try {
            const authServerUrl = env?.AUTH_SERVER_URL;
            if (!authServerUrl) {
                throw new Error('Missing AUTH_SERVER_URL configuration');
            }

            const profileUrl = `${authServerUrl}/api/users/${encodeURIComponent(username)}`;
            const response = await fetchUpstream(profileUrl);
            if (!response.ok) throw new Error(`Auth server error: ${response.status}`);

            const profile = await response.json();
            if (profile) {
                const displayName = profile.display_name || profile.username;
                const title = `${displayName} (@${profile.username})`;
                let description = profile.about || `View ${displayName}'s profile on Monochrome.`;

                if (profile.status) {
                    try {
                        const statusObj = JSON.parse(profile.status);
                        description = `Listening to: ${statusObj.text}\n\n${description}`;
                    } catch {
                        description = `Listening to: ${profile.status}\n\n${description}`;
                    }
                }

                const imageUrl = sanitizeHttpUrl(profile.avatar_url) || 'https://monochrome.st/assets/appicon.png';
                const bannerUrl = sanitizeHttpUrl(profile.banner_url);
                const bodyHtml = `
                    <h1>${escapeHtml(title)}</h1>
                    <p>${escapeHtml(description)}</p>
                    <img src="${escapeHtml(imageUrl)}" alt="Profile Avatar">
                    ${bannerUrl ? `<img src="${escapeHtml(bannerUrl)}" alt="Profile Banner">` : ''}
                `.trim();

                return renderBotMetaResponse({
                    title,
                    description,
                    imageUrl,
                    ogType: 'profile',
                    index: false,
                    pageUrl: new URL(request.url).href,
                    bodyHtml,
                });
            }
        } catch (error) {
            console.error(`Error for user profile ${username}:`, error);
        }
    }

    return serveSpaFallback(request, env);
}
