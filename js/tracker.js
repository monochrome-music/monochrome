//js/tracker.js
import { setPageMeta } from './pageMeta.js';
import {
    ARTISTS_CSV_URL,
    ASSETS_BASE_URL,
    getSheetId,
    normalizeArtistName,
    parseArtistsCSV,
} from '../functions/_shared/trackerCsv.js';
import { playTracks } from './collectionActions.js';
import { formatTime } from './duration.js';
import { escapeHtml, formatCount } from './text.js';
import { createPlaceholder } from './trackMarkup.js';

let artistsData = [];

// Map to store artist info keyed by sheetId for quick lookup
const artistBySheetId = new Map();

// Normalize artist name for image URL (no spaces, no special chars, all lowercase)

// Clean song title for scrobbling (remove producer credits)
function cleanSongTitle(title) {
    if (!title) return '';
    // Remove (prod. ...), (produced by ...), [prod. ...], etc.
    return title
        .replace(/\s*[([]\s*prod\.?\s+[^)\]]+[)\]]/gi, '')
        .replace(/\s*[([]\s*produced\s+by\s+[^)\]]+[)\]]/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

async function loadArtistsData() {
    try {
        const response = await fetch(ARTISTS_CSV_URL);
        if (!response.ok) throw new Error('Network response was not ok');
        const text = await response.text();
        artistsData = parseArtistsCSV(text);

        // Build sheetId lookup map
        artistBySheetId.clear();
        artistsData.forEach((artist) => {
            const sheetId = getSheetId(artist.url);
            if (sheetId) {
                artistBySheetId.set(sheetId, artist);
            }
        });
    } catch (e) {
        console.error('Failed to load Artists List:', e);
    }
}

// The artists CSV provides the tracker id directly: either a bare Google Sheets
// id or a tracker domain (yetracker.net, franktracker.net, deftonestracker, ...).
// Whatever it is, it's used as-is on the tracker API.

const TRACKER_API_BASE = 'https://trackerapi.artistgrid.cx/sh/';

// Artist images live at assets.artistgrid.cx/{format}/{normalizedname}.{format}
function artistImageUrl(name, format) {
    return `${ASSETS_BASE_URL}/${format}/${normalizeArtistName(name)}.${format}`;
}

function artistPictureHTML(name, imgAttrs = '') {
    return `
        <picture>
            <source srcset="${artistImageUrl(name, 'jxl')}" type="image/jxl">
            <source srcset="${artistImageUrl(name, 'webp')}" type="image/webp">
            <img crossorigin="anonymous" referrerpolicy="no-referrer" src="${artistImageUrl(name, 'jpg')}" alt="${escapeHtml(name)}" ${imgAttrs} onerror="this.src='/images/cover_placeholder.svg'">
        </picture>
    `;
}

// Wrap an existing <img> element in a <picture> with jxl/webp sources
function setArtistHeaderImage(imgEl, name) {
    let picture = imgEl.parentElement;
    if (!picture || picture.tagName !== 'PICTURE') {
        picture = document.createElement('picture');
        imgEl.replaceWith(picture);
        picture.appendChild(imgEl);
    }
    picture.querySelectorAll('source').forEach((s) => s.remove());
    const jxlSource = document.createElement('source');
    jxlSource.srcset = artistImageUrl(name, 'jxl');
    jxlSource.type = 'image/jxl';
    const webpSource = document.createElement('source');
    webpSource.srcset = artistImageUrl(name, 'webp');
    webpSource.type = 'image/webp';
    picture.insertBefore(webpSource, imgEl);
    picture.insertBefore(jxlSource, webpSource);
    imgEl.onerror = function () {
        picture.querySelectorAll('source').forEach((s) => s.remove());
        this.onerror = null;
        this.src = '/images/cover_placeholder.svg';
    };
    imgEl.src = artistImageUrl(name, 'jpg');
}

// Short label for a project card/header (the full `timeline` field is a long historical blurb)
function eraSubtitle(era) {
    return (era.aka && era.aka[0]) || 'Unreleased';
}

async function fetchTrackerData(sheetId) {
    try {
        const response = await fetch(`${TRACKER_API_BASE}${sheetId}/`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } catch (e) {
        console.error('Failed to fetch tracker data', e);
        return null;
    }
}

function parseDuration(durationStr) {
    if (!durationStr || durationStr === 'N/A') return 0;
    const parts = durationStr.replace(/[^0-9:]/g, '').split(':');
    if (parts.length === 2) {
        return (parseInt(parts[0]) || 0) * 60 + (parseInt(parts[1]) || 0);
    }
    return 0;
}

function getDirectUrl(rawUrl) {
    if (!rawUrl) return null;

    // For other URLs, check if they look like direct audio files
    const audioExtensions = ['.mp3', '.m4a', '.flac', '.wav', '.ogg', '.aac'];
    const hasAudioExt = audioExtensions.some((ext) => rawUrl.toLowerCase().includes(ext));

    if (hasAudioExt) {
        return rawUrl;
    }

    // Return null for URLs that don't look like direct audio files
    return null;
}

// Convert tracker song to standard track format
function createTrackFromSong(song, era, artistName, index, sheetId = '') {
    const isValidUrl = (u) => u && u.url && typeof u.url === 'string' && u.url.trim().length > 0;
    const rawUrl = Array.isArray(song?.links) ? song.links.find(isValidUrl) : null;
    let directUrl = null;
    if (rawUrl) {
        try {
            directUrl = getDirectUrl(rawUrl.url.trim());
        } catch {
            directUrl = null;
        }
    }
    const duration = parseDuration(song.track_length);
    const title = (song.name && (song.name.title || song.name.raw)) || 'Unknown';
    const cleanTitle = cleanSongTitle(title);
    const category = song.quality && song.quality !== 'Not Available' ? song.quality : song.available_length || '';

    return {
        id: `tracker-${sheetId}-${era.name}-${index}`,
        title: title,
        cleanTitle: cleanTitle,
        artist: {
            name: artistName,
        },
        artists: [
            {
                name: artistName,
            },
        ],
        album: {
            title: era.name,
            cover: era.cover_art,
        },
        duration: duration,
        trackNumber: index + 1,
        isTracker: true,
        audioUrl: directUrl,
        remoteUrl: directUrl,
        explicit: false,
        isUnavailable: !directUrl,
        // Additional tracker-specific data for context menu
        trackerInfo: {
            sheetId: sheetId,
            timeline: eraSubtitle(era),
            description: song.notes || '',
            sourceUrl: rawUrl,
            category: category,
        },
    };
}

/** Converts every song of an era to the standard track format. */
const getEraTracks = (era, artistName, sheetId) =>
    (era.tracks || []).map((song, index) => createTrackFromSong(song, era, artistName, index, sheetId));

const getPlayable = (tracks) => tracks.filter((track) => !track.isUnavailable);

/**
 * Fills a grid with one card per unreleased project.
 *
 * @param {HTMLElement} container
 * @param {{ artist: object, sheetId: string, eras: object[] }} source
 * @param {object} ui The renderer that owns the shared card markup.
 */
export function renderProjectCards(container, { artist, sheetId, eras }, ui) {
    const projects = eras.filter((era) => era.tracks?.length > 0);
    container.innerHTML = projects
        .map((era) =>
            ui.createBaseCardHTML({
                type: 'tracker-project',
                id: encodeURIComponent(era.name),
                href: `/unreleased/${sheetId}/${encodeURIComponent(era.name)}`,
                title: escapeHtml(era.name),
                subtitle: `${escapeHtml(eraSubtitle(era))} • ${formatCount(era.tracks.length, 'Track')}`,
                imageHTML: ui.getCoverHTML(null, '', 'card-image', 'lazy', null, 'album', era.cover_art),
                hasMenu: false,
            })
        )
        .join('');

    Array.from(container.children).forEach((card, index) => {
        card.querySelector('.card-play-btn').addEventListener('click', (event) => {
            event.stopPropagation();
            void playTracks(getPlayable(getEraTracks(projects[index], artist.name, sheetId)));
        });
    });
}

/** Returns the artist and their tracker data, or null when either cannot be loaded. */
async function loadTracker(sheetId) {
    if (!artistsData.length) await loadArtistsData();
    const artist = artistBySheetId.get(sheetId);
    const data = artist && (await fetchTrackerData(sheetId));
    return data?.eras ? { artist, sheetId, eras: data.eras } : null;
}

// Render tracker artist page (grid of projects)
export async function renderTrackerArtistPage(sheetId, container, ui) {
    const nameEl = document.getElementById('tracker-artist-detail-name');
    const metaEl = document.getElementById('tracker-artist-detail-meta');
    const searchInput = document.getElementById('unreleased-search-input');
    const resultsContainer = document.getElementById('unreleased-search-results');
    const playBtn = document.getElementById('play-tracker-artist-btn');

    nameEl.textContent = '';
    metaEl.textContent = '';
    searchInput.value = '';
    searchInput.oninput = null;
    resultsContainer.hidden = true;
    container.hidden = false;
    playBtn.disabled = true;
    container.innerHTML = ui.createSkeletonCards(6);

    const tracker = await loadTracker(sheetId);
    if (!tracker) {
        nameEl.textContent = 'Artist Not Available';
        container.innerHTML = createPlaceholder('The Tracker Did Not Load. Try Again in a Few Minutes.');
        return;
    }

    const { artist, eras } = tracker;
    setArtistHeaderImage(document.getElementById('tracker-artist-detail-image'), artist.name);
    nameEl.textContent = artist.name;
    metaEl.textContent = formatCount(eras.length, 'Unreleased Project');
    setPageMeta({
        title: `${artist.name} Unreleased Songs`,
        description: `Unreleased songs, demos, and eras by ${artist.name}.`,
    });

    const allTracks = eras.flatMap((era) => getEraTracks(era, artist.name, sheetId));
    playBtn.disabled = false;
    playBtn.onclick = () => void playTracks(getPlayable(allTracks), { shuffle: true });

    const projectControls = await ui.setupListControls('tracker-artist-projects-container', {
        key: 'unreleased-projects',
        items: eras.filter((era) => era.tracks?.length > 0),
        noun: 'Projects',
        orderLabel: 'Timeline',
        hasSearch: false,
        render: (shown) => renderProjectCards(container, { ...tracker, eras: shown }, ui),
    });

    searchInput.oninput = async () => {
        const query = searchInput.value.toLowerCase().trim();
        container.hidden = Boolean(query);
        projectControls.host.hidden = Boolean(query) || eras.length < 2;
        resultsContainer.hidden = !query;
        if (!query) return;

        const matches = allTracks.filter((track) => track.title.toLowerCase().includes(query));
        if (matches.length > 0) await ui.renderListWithTracks(resultsContainer, matches, true);
        else resultsContainer.innerHTML = createPlaceholder('No Songs Found. Check the Spelling or Try Fewer Words.');
    };
}

/** Fills the page shared by unreleased projects and unreleased songs. */
async function renderTrackerDetail({ tracker, era, type, title, meta, queue, rows, startIndex = 0 }, ui) {
    const { artist, sheetId, eras } = tracker;
    const byId = (id) => document.getElementById(id);

    byId('tracker-project-image').src = era.cover_art || '/images/cover_placeholder.svg';
    byId('tracker-project-type').textContent = type;
    byId('tracker-project-title').textContent = title;
    byId('tracker-project-meta').innerHTML = [
        `<a href="/unreleased/${sheetId}">${escapeHtml(artist.name)}</a>`,
        ...meta,
    ].join(' • ');

    const playBtn = byId('play-tracker-project-btn');
    playBtn.disabled = queue.length === 0;
    playBtn.onclick = () => void playTracks(rows.length > 1 ? getPlayable(controls.shown) : queue.slice(startIndex));
    const shuffleBtn = byId('shuffle-tracker-project-btn');
    shuffleBtn.hidden = rows.length < 2;
    shuffleBtn.onclick = () => void playTracks(queue, { shuffle: true });

    const controls = await ui.setupListControls('tracker-project-tracklist', {
        key: 'unreleased-tracks',
        items: rows,
        noun: 'Songs',
        orderLabel: 'Tracker Order',
        render: (shown) => ui.renderListWithTracks(byId('tracker-project-tracklist'), shown, false),
    });

    const otherEras = eras.filter((other) => other.name !== era.name);
    byId('tracker-project-more-section').hidden = otherEras.length === 0;
    byId('tracker-project-more-title').textContent = `More From ${artist.name}`;
    renderProjectCards(byId('tracker-project-more'), { artist, sheetId, eras: otherEras }, ui);

    setPageMeta({
        title: `${title} by ${artist.name}`,
        description: `Unreleased songs by ${artist.name} from ${title}.`,
    });
}

function showTrackerDetailError(title) {
    document.getElementById('tracker-project-title').textContent = title;
    document.getElementById('tracker-project-meta').textContent = '';
    document.getElementById('tracker-project-more-section').hidden = true;
    document.getElementById('tracker-project-tracklist').innerHTML = createPlaceholder(
        'The Tracker Did Not Load. Try Again in a Few Minutes.'
    );
}

// Render individual tracker project page
export async function renderTrackerProjectPage(sheetId, projectName, ui) {
    const tracker = await loadTracker(sheetId);
    const era = tracker?.eras.find((candidate) => candidate.name === projectName);
    if (!era) {
        showTrackerDetailError('Project Not Available');
        return;
    }

    const rows = getEraTracks(era, tracker.artist.name, sheetId);
    const queue = getPlayable(rows);
    await renderTrackerDetail(
        {
            tracker,
            era,
            type: 'Unreleased Project',
            title: era.name,
            meta: [
                escapeHtml(eraSubtitle(era)),
                formatCount(rows.length, 'Track'),
                ...(queue.length < rows.length ? [`${queue.length} Playable`] : []),
            ],
            queue,
            rows,
        },
        ui
    );
}

// Render the unreleased page with all artists
export async function renderUnreleasedPage(container, ui) {
    container.innerHTML = ui.createSkeletonCards(12, true);

    if (artistsData.length === 0) await loadArtistsData();
    const artists = artistsData
        .map((artist) => ({ name: artist.name, sheetId: getSheetId(artist.url) }))
        .filter(({ name, sheetId }) => name && sheetId);

    const render = (matches) => {
        container.innerHTML = matches.length
            ? matches
                  .map(({ name, sheetId }) =>
                      ui.createBaseCardHTML({
                          type: 'tracker-artist',
                          id: sheetId,
                          href: `/unreleased/${sheetId}`,
                          title: escapeHtml(name),
                          imageHTML: artistPictureHTML(name, 'class="card-image" loading="lazy"'),
                          hasPlay: false,
                          hasMenu: false,
                          extraClasses: 'artist',
                      })
                  )
                  .join('')
            : createPlaceholder('The Artist List Did Not Load. Try Again in a Few Minutes.');
    };
    await ui.setupListControls('unreleased-content', {
        key: 'unreleased-artists',
        items: artists,
        noun: 'Artists',
        orderLabel: 'Tracker Order',
        render,
    });
}

// Render track page for unreleased songs
export async function renderTrackerTrackPage(trackId, ui) {
    // Track IDs look like tracker-{sheetId}-{eraName}-{index}, where the era name may contain hyphens
    const [, sheetId, ...rest] = trackId.split('-');
    const trackIndex = Number.parseInt(rest.pop(), 10);
    const eraName = decodeURIComponent(rest.join('-'));

    const tracker = await loadTracker(sheetId);
    const era = tracker?.eras.find((candidate) => candidate.name === eraName);
    const tracks = era ? getEraTracks(era, tracker.artist.name, sheetId) : [];
    const track = tracks[trackIndex];
    if (!track) {
        showTrackerDetailError('Song Not Available');
        return;
    }

    const queue = getPlayable(tracks);
    await renderTrackerDetail(
        {
            tracker,
            era,
            type: 'Unreleased Song',
            title: track.title,
            meta: [
                `<a href="/unreleased/${sheetId}/${encodeURIComponent(era.name)}">${escapeHtml(era.name)}</a>`,
                ...(track.duration ? [formatTime(track.duration)] : []),
            ],
            queue: track.isUnavailable ? [] : queue,
            startIndex: Math.max(0, queue.indexOf(track)),
            rows: [track],
        },
        ui
    );
}

export async function initTracker() {
    await loadArtistsData();
}

// Helper function to find a tracker artist by name (for use in normal artist pages)
export function findTrackerArtistByName(artistName) {
    // First try exact match
    if (!artistName) return null;

    let match = artistsData.find((a) => a.name?.toLowerCase() === artistName.toLowerCase());
    if (match) return match;

    // Try fuzzy match (remove special chars and spaces)
    const normalized = artistName.toLowerCase().replace(/[^a-z0-9]/g, '');
    match = artistsData.find((a) => {
        if (!a.name) return false;
        const aNormalized = a.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        return aNormalized === normalized || aNormalized.includes(normalized) || normalized.includes(aNormalized);
    });

    return match || null;
}

// Helper function to get artist's unreleased projects (for use in normal artist pages)
export async function getArtistUnreleasedProjects(artistName) {
    const artist = findTrackerArtistByName(artistName);
    if (!artist) return null;

    const sheetId = getSheetId(artist.url);
    if (!sheetId) return null;

    const trackerData = await fetchTrackerData(sheetId);
    if (!trackerData || !trackerData.eras) return null;

    return {
        artist,
        sheetId,
        eras: trackerData.eras,
    };
}
