import { downloadTextFile } from './fileDownload.ts';
import { db } from './db.js';
import { MusicAPI } from './music-api.js';
import { importToLibrary, parseDynamicCSV, parseJSPF, parseM3U, parseXML, parseXSPF } from './playlist-importer.js';
import { showAlertDialog } from './ui/components/index.js';
import { setButtonLabel } from './buttonLabel.js';
import { sanitizeForFilename } from './fileNames.js';
import { escapeHtml, formatCount } from './text.js';

const PARSERS = { jspf: parseJSPF, xspf: parseXSPF, xml: parseXML, m3u: parseM3U };

const byId = (id) => document.getElementById(id);

function createProgressView() {
    const element = byId('csv-import-progress');
    const currentTrack = element.querySelector('.current-track');
    const currentArtist = element.querySelector('.current-artist');
    const view = {
        show: () => {
            element.style.display = '';
            view.update({ current: 0, total: 0, title: 'Reading the File…' });
        },
        hide: () => {
            element.style.display = 'none';
        },
        update: ({ current = 0, total = 0, title = '', artist = '' }) => {
            byId('csv-progress-fill').style.width = `${total > 0 ? Math.min((current / total) * 100, 100) : 0}%`;
            byId('csv-progress-current').textContent = current;
            byId('csv-progress-total').textContent = total;
            currentTrack.textContent = title;
            currentArtist.textContent = artist;
        },
    };
    return view;
}

async function parseCsvFile(text, view, options) {
    const total = Math.max(0, text.trim().split('\n').length - 1);
    const result = await parseDynamicCSV(
        text,
        MusicAPI.instance,
        (progress) => view.update({ current: progress.current, total, title: progress.currentItem }),
        { strictArtistMatch: true, strictAlbumMatch: options.strictAlbumMatch }
    );
    const missingTracks = result.missingItems.filter((item) => item.type === 'track');
    const isLibraryExport =
        result.albums.length > 0 || result.artists.length > 0 || Object.keys(result.playlists).length > 1;
    if (!isLibraryExport) return { tracks: result.tracks, missingTracks };

    const added = await importToLibrary(result, db, (progress) => view.update({ title: `Adding ${progress.item}` }), {
        favoriteTracks: false,
        favoriteAlbums: false,
        favoriteArtists: false,
    });
    const summary = [
        [added.tracks.added, 'Track'],
        [added.albums.added, 'Album'],
        [added.artists.added, 'Artist'],
        [added.playlists.created, 'Playlist'],
    ]
        .filter(([count]) => count > 0)
        .map(([count, label]) => formatCount(count, label));
    const missing = result.missingItems.length;
    await showAlertDialog({
        title: 'Import Complete',
        message: `${summary.length ? `Added ${summary.join(', ')}.` : 'Nothing New Was Added.'}${
            missing ? ` ${formatCount(missing, 'Item')} Could Not Be Matched.` : ''
        }`,
    });
    return { tracks: result.tracks, missingTracks, importedToLibrary: true };
}

/**
 * Parses the playlist file the user chose, with a progress view and an error dialog on failure.
 *
 * @param {{ strictAlbumMatch?: boolean }} [options={}]
 * @returns {Promise<{ tracks: object[], missingTracks: object[], metadata?: object, importedToLibrary?: boolean } | null>}
 *   An empty track list when no file was chosen, or null when the import failed
 */
export async function importSelectedPlaylistFile(options = {}) {
    const type = ['jspf', 'csv', 'xspf', 'xml', 'm3u'].find((name) => byId(`${name}-file-input`).files.length > 0);
    if (!type) return { tracks: [], missingTracks: [] };

    const view = createProgressView();
    view.show();
    try {
        const text = await byId(`${type}-file-input`).files[0].text();
        const result =
            type === 'csv'
                ? await parseCsvFile(text, view, options)
                : await PARSERS[type](text, MusicAPI.instance, (progress) =>
                      view.update({
                          current: progress.current,
                          total: progress.total,
                          title: progress.currentTrack,
                          artist: progress.currentArtist || '',
                      })
                  );
        if (result.tracks.length === 0 && !result.importedToLibrary) {
            await showAlertDialog({
                title: 'Import Failed',
                message: `No Tracks Were Found in the ${type.toUpperCase()} File. Check Its Format, Then Try Again.`,
            });
            return null;
        }
        return { ...result, metadata: result.jspfData?.playlist };
    } catch (error) {
        console.error(`Failed to parse ${type} file:`, error);
        await showAlertDialog({
            title: 'Import Failed',
            message: `The ${type.toUpperCase()} File Could Not Be Read: ${error.message}`,
        });
        return null;
    } finally {
        view.hide();
    }
}

/**
 * Lists the tracks an import could not match, with copy and CSV export actions.
 *
 * @param {Array<string|object>} missingTracks
 * @param {string} playlistName
 */
export function showMissingTracks(missingTracks, playlistName) {
    const modal = byId('missing-tracks-modal');
    const labels = missingTracks.map((track) =>
        typeof track === 'string' ? track : [track.artist, track.title].filter(Boolean).join(' - ')
    );
    byId('missing-tracks-list-ul').innerHTML = labels.map((label) => `<li>${escapeHtml(label)}</li>`).join('');

    const copyBtn = byId('copy-missing-tracks-btn');
    copyBtn.onclick = async () => {
        await navigator.clipboard.writeText(labels.join('\n'));
        setButtonLabel(copyBtn, 'Copied');
        setTimeout(() => setButtonLabel(copyBtn, 'Copy List'), 2000);
    };

    byId('export-missing-tracks-csv-btn').onclick = () => {
        const quote = (value) => `"${String(value || '').replace(/"/g, '""')}"`;
        const rows = missingTracks.map((track) =>
            typeof track === 'string'
                ? [track, '', ''].map(quote).join(',')
                : [track.artist, track.title, track.album].map(quote).join(',')
        );
        downloadTextFile(
            ['Artist,Title,Album', ...rows].join('\n'),
            `${sanitizeForFilename(playlistName)} Missing Tracks.csv`,
            'text/csv;charset=utf-8'
        );
    };

    const close = () => modal.classList.remove('active');
    modal.querySelector('.close-missing-tracks').onclick = close;
    modal.querySelector('.modal-overlay').onclick = close;
    modal.classList.add('active');
}
