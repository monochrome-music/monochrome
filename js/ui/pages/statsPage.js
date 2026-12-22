import { db } from '../../db.js';
import { listeningTracker } from '../../listening-tracker.js';
import { showNotification } from '../../notifications.js';
import { escapeHtml, formatCount } from '../../text.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { showConfirmDialog } from '../components/index.js';

const TOP_COUNT = 10;

/** 45 becomes "Under 1 Min", 5400 becomes "1 H 30 Min". */
export function formatListeningTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    if (minutes < 1) return 'Under 1 Min';
    const hours = Math.floor(minutes / 60);
    return [hours ? `${hours.toLocaleString('en-US')} H` : '', minutes % 60 || !hours ? `${minutes % 60} Min` : '']
        .filter(Boolean)
        .join(' ');
}

/** Listening Stats, built only from what this browser recorded. */
export const statsPage = {
    async renderStatsPage() {
        await this.showPage('stats');
        const { trackCount, artistCount, playCount, totalPlayTime, topTracks, topArtists } =
            listeningTracker.getSummary(TOP_COUNT);
        const hasStats = playCount > 0;
        document.getElementById('stats-empty').innerHTML = hasStats
            ? ''
            : createPlaceholder('No Stats Yet. Play Some Music and They Appear Here.');
        document.getElementById('stats-content').hidden = !hasStats;

        const clearButton = document.getElementById('clear-stats-btn');
        clearButton.hidden = !hasStats;
        clearButton.onclick = async () => {
            const isConfirmed = await showConfirmDialog({
                title: 'Clear Listening Stats',
                message:
                    'Play Counts and Listening Time Are Removed. Recommendations Start Over. This Cannot Be Undone.',
                confirmLabel: 'Clear Stats',
                isDanger: true,
            });
            if (!isConfirmed) return;
            listeningTracker.clear();
            showNotification('Listening Stats Cleared');
            await this.renderStatsPage();
        };
        if (!hasStats) return;

        document.getElementById('stats-figures').innerHTML = [
            ['Listening Time', formatListeningTime(totalPlayTime)],
            ['Plays', playCount.toLocaleString('en-US')],
            ['Songs', trackCount.toLocaleString('en-US')],
            ['Artists', artistCount.toLocaleString('en-US')],
        ]
            .map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`)
            .join('');

        const mostArtistPlays = Math.max(1, ...topArtists.map(({ playCount: plays }) => plays));
        document.getElementById('stats-artists-section').hidden = topArtists.length === 0;
        document.getElementById('stats-artists').innerHTML = topArtists
            .map(
                ({ id, name, playCount: plays }) => `
                <li>
                    <a href="/artist/${encodeURIComponent(id)}">${escapeHtml(name)}</a>
                    <span class="stats-count">${formatCount(plays, 'Play')}</span>
                    <span class="stats-bar" style="--share: ${plays / mostArtistPlays}"></span>
                </li>`
            )
            .join('');

        // Titles and covers come from history. Songs cleared from it have no details left to show.
        const history = new Map((await db.getHistory()).map((track) => [String(track.id), track]));
        const rows = topTracks
            .filter(({ id }) => history.has(id))
            .slice(0, TOP_COUNT)
            .map(({ id, playCount: plays }) => ({ ...history.get(id), _playCount: plays }));
        document.getElementById('stats-songs-section').hidden = rows.length === 0;
        await this.renderListWithTracks(document.getElementById('stats-songs'), rows, true);
    },
};
