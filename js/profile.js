import { LASTFM_API_KEY } from './lastfm.js';
import { showNotification } from './notifications.js';
import { syncManager } from './accounts/pocketbase.js';
import { navigate } from './navigation.js';
import { MusicAPI } from './music-api.js';
import { apiSettings } from './storage.js';
import { setButtonLabel } from './buttonLabel.js';
import { debounce } from './scheduling.js';
import { escapeHtml, formatCount } from './text.js';
import { uploadMediaImage } from './mediaUpload.js';
import { sanitizeHttpUrl } from './security.js';
import { Player } from './player.js';
import { SVG_CLOSE } from './icons.ts';
import { coverQueryAttr } from './covers.js';

const FALLBACK_IMAGE = '/images/user_placeholder.svg';
const MAX_FAVORITE_ALBUMS = 5;

const byId = (id) => document.getElementById(id);

const editProfileModal = byId('edit-profile-modal');
const editProfileBtn = byId('profile-edit-btn');

const editUsername = byId('edit-profile-username');
const editDisplayName = byId('edit-profile-display-name');
const editAvatar = byId('edit-profile-avatar');
const editBanner = byId('edit-profile-banner');
const editStatusSearch = byId('edit-profile-status-search');
const editStatusJson = byId('edit-profile-status-json');
const statusSearchResults = byId('status-search-results');
const statusPreview = byId('status-preview');
const editFavoriteAlbumsList = byId('edit-favorite-albums-list');
const editFavoriteAlbumsSearch = byId('edit-favorite-albums-search');
const editFavoriteAlbumsResults = byId('edit-favorite-albums-results');
const editAbout = byId('edit-profile-about');
const editWebsite = byId('edit-profile-website');
const editLastfm = byId('edit-profile-lastfm');
const privacyPlaylists = byId('privacy-playlists-toggle');
const privacyLastfm = byId('privacy-lastfm-toggle');
const saveProfileBtn = byId('edit-profile-save');
const usernameError = byId('username-error');

let currentFavoriteAlbums = [];
const api = new MusicAPI(apiSettings);

const sanitizeCoverUrl = (url) => {
    if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) {
        return url;
    }
    return sanitizeHttpUrl(url) || FALLBACK_IMAGE;
};

const imageHTML = (url, className, id = '') =>
    `<img crossorigin="anonymous" referrerpolicy="no-referrer" ${id ? `id="${id}"` : ''} src="${escapeHtml(sanitizeCoverUrl(url))}" class="${className}" alt="" loading="lazy">`;

/** Replaces images that fail to load with the app icon. */
const attachImageFallbacks = (container) => {
    container.querySelectorAll('img').forEach((img) => {
        img.addEventListener('error', () => img.setAttribute('src', FALLBACK_IMAGE), { once: true });
    });
};

function setupImageUploadControl(idPrefix) {
    const urlInput = byId(idPrefix);
    const fileInput = byId(`${idPrefix}-file`);
    const uploadBtn = byId(`${idPrefix}-upload-btn`);
    const toggleBtn = byId(`${idPrefix}-toggle-btn`);
    const statusEl = byId(`${idPrefix}-upload-status`);

    let useUrl = false;

    const updateUI = () => {
        uploadBtn.hidden = useUrl;
        urlInput.hidden = !useUrl;
        toggleBtn.textContent = useUrl ? 'Upload Image Instead' : 'Use Image URL';
    };

    const setStatus = (text, isError = false) => {
        statusEl.hidden = !text;
        statusEl.textContent = text;
        statusEl.classList.toggle('text-danger', isError);
    };

    toggleBtn.addEventListener('click', () => {
        useUrl = !useUrl;
        updateUI();
    });

    uploadBtn.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', async () => {
        const file = fileInput.files[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setStatus('That File Is Not an Image. Choose a JPG, PNG, or WebP File.', true);
            return;
        }

        setStatus('Uploading…');
        uploadBtn.disabled = true;
        try {
            urlInput.value = await uploadMediaImage(file, { normalizeSpaces: true });
            setStatus('Image Uploaded. Save Your Profile to Apply It.');
        } catch (error) {
            console.error('Profile image upload failed:', error);
            setStatus('The Image Could Not Be Uploaded. Try Again or Use an Image URL.', true);
        } finally {
            uploadBtn.disabled = false;
            fileInput.value = '';
        }
    });

    return (currentUrl) => {
        urlInput.value = currentUrl || '';
        useUrl = !!currentUrl;
        updateUI();
        setStatus('');
    };
}

const resetAvatarControl = setupImageUploadControl('edit-profile-avatar');
const resetBannerControl = setupImageUploadControl('edit-profile-banner');

function renderStatus(status) {
    const statusEl = byId('profile-status');
    statusEl.hidden = !status;
    statusEl.replaceChildren();
    if (!status) return;

    let statusObj;
    try {
        statusObj = JSON.parse(status);
    } catch {
        statusObj = null;
    }

    if (!statusObj?.text) {
        statusEl.textContent = `Listening To ${status}`;
        return;
    }

    const image = document.createElement('img');
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.src = sanitizeCoverUrl(statusObj.image);
    image.alt = '';

    const label = document.createElement('span');
    label.textContent = 'Listening To';

    const link = document.createElement('a');
    link.className = 'text-link';
    link.textContent = statusObj.text;
    if (typeof statusObj.link === 'string' && /^\/(?!\/)/.test(statusObj.link)) link.href = statusObj.link;

    statusEl.append(image, label, link);
}

function renderFavoriteAlbums(albums) {
    const section = byId('profile-favorite-albums-section');
    const container = byId('profile-favorite-albums-container');
    section.hidden = !albums?.length;
    container.innerHTML = (albums || [])
        .map(
            (album) => `
                <div class="media-row">
                    ${imageHTML(api.getCoverUrl(album.cover), 'media-row-image')}
                    <div class="media-row-text">
                        <a class="media-row-title text-link" href="/album/${encodeURIComponent(album.id)}">${escapeHtml(album.title)}</a>
                        <div class="media-row-subtitle">${escapeHtml(album.artist)}</div>
                        ${album.description ? `<p class="media-row-note">${escapeHtml(album.description)}</p>` : ''}
                    </div>
                </div>`
        )
        .join('');
    attachImageFallbacks(container);
}

function renderPlaylists(playlists, isOwner) {
    const container = byId('profile-playlists-container');
    const visible = Object.values(playlists || {}).filter((playlist) => playlist.isPublic || isOwner);
    container.innerHTML = visible.length
        ? visible
              .map((playlist) => {
                  const href = `/userplaylist/${encodeURIComponent(playlist.id)}`;
                  return `
                <div class="card" data-user-playlist-id="${escapeHtml(String(playlist.id))}" data-href="${href}">
                    <div class="card-image-wrapper">${imageHTML(playlist.cover, 'card-image')}</div>
                    <div class="card-info">
                        <div class="card-text">
                            <h3 class="card-title"><a href="${href}">${escapeHtml(playlist.name)}</a></h3>
                            <p class="card-subtitle">${formatCount(playlist.numberOfTracks || 0, 'Track')}</p>
                        </div>
                    </div>
                </div>`;
              })
              .join('')
        : '<p class="placeholder-text">No Public Playlists Yet.</p>';
    attachImageFallbacks(container);
}

const getArtistName = ({ artist }) =>
    artist?.name || artist?.['#text'] || (typeof artist === 'string' && artist) || 'Unknown Artist';

function getScrobbleTime(track) {
    if (track['@attr']?.nowplaying === 'true') return 'Scrobbling Now';
    if (!track.date) return '';
    return new Date(track.date.uts * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

const getPlayCount = (item) => formatCount(parseInt(item.playcount || '0', 10) || 0, 'Play');

/** One entry per Last.fm section: where it renders, what it requests, and how each item reads. */
const LASTFM_SECTIONS = [
    {
        id: 'recent-scrobbles',
        kind: 'track',
        method: 'user.getrecenttracks',
        limit: 5,
        pick: (data) => data.recenttracks?.track,
        note: getScrobbleTime,
    },
    {
        id: 'top-artists',
        kind: 'artist',
        method: 'user.gettopartists',
        limit: 6,
        pick: (data) => data.topartists?.artist,
        note: getPlayCount,
    },
    {
        id: 'top-albums',
        kind: 'album',
        method: 'user.gettopalbums',
        limit: 6,
        pick: (data) => data.topalbums?.album,
        note: getArtistName,
    },
    {
        id: 'top-tracks',
        kind: 'track',
        method: 'user.gettoptracks',
        limit: 5,
        pick: (data) => data.toptracks?.track,
        note: getPlayCount,
    },
];

async function fetchLastFm({ method, limit, pick }, username) {
    const params = new URLSearchParams({ method, user: username, api_key: LASTFM_API_KEY, format: 'json', limit });
    const response = await fetch(`https://ws.audioscrobbler.com/2.0/?${params}`);
    if (!response.ok) throw new Error(`Last.fm ${method} responded with ${response.status}`);
    const items = pick(await response.json());
    if (!items) return [];
    return Array.isArray(items) ? items : [items];
}

/** Opens the best catalogue match for a Last.fm item, which carries no catalogue id of its own. */
async function openLastFmItem(kind, name, artist) {
    try {
        if (kind === 'artist') {
            const { items } = await api.searchArtists(name, { limit: 1 });
            if (items.length) return navigate(`/artist/${items[0].id}`);
        } else if (kind === 'album') {
            const { items } = await api.searchAlbums(`${name} ${artist}`, { limit: 1 });
            if (items.length) return navigate(`/album/${items[0].id}`);
        } else {
            const { items } = await api.searchTracks(`${name} ${artist}`, { limit: 1 });
            if (items.length && Player.instance) {
                Player.instance.setQueue([items[0]], 0);
                return await Player.instance.playTrackFromQueue();
            }
        }
        showNotification(`“${name}” Is Not in the Catalog.`, 'info');
    } catch (error) {
        console.error('Last.fm lookup failed:', error);
        showNotification(`“${name}” Could Not Be Opened. Check Your Connection and Try Again.`, 'error');
    }
}

/** Finds catalogue artwork for a Last.fm item that has none, falling back to the artist picture. */
async function findFallbackCover(kind, name, artist) {
    if (kind !== 'artist') {
        const search = kind === 'album' ? api.searchAlbums : api.searchTracks;
        const results = await search.call(api, `${name} ${artist}`, { limit: 5 }).catch(() => null);
        const cover = results?.items?.map((item) => item.album?.cover || item.cover).find(Boolean);
        if (cover) return api.getCoverUrl(cover);
    }
    const artists = await api.searchArtists(artist, { limit: 3 }).catch(() => null);
    const picture = artists?.items?.find((item) => item.picture)?.picture;
    return picture ? api.getArtistPictureUrl(picture) : null;
}

async function renderLastFmSection(config, username) {
    const { id, kind, note } = config;
    const items = await fetchLastFm(config, username);
    if (!items.length) return;

    const container = byId(`profile-${id}-container`);
    const rows = items.map((item, index) => {
        const name = String(item.name || '');
        const artist = kind === 'artist' ? name : getArtistName(item);
        const image = getLastFmImage(item.image);
        return { name, artist, image, note: note(item), imageId: `profile-${id}-image-${index}` };
    });

    container.innerHTML = rows
        .map((row, index) => {
            const href = `/search/${encodeURIComponent(kind === 'artist' ? row.name : `${row.name} ${row.artist}`)}`;
            const title = `<a href="${escapeHtml(href)}">${escapeHtml(row.name)}</a>`;
            if (kind === 'track') {
                return `
                    <div class="track-item lastfm-track" data-index="${index}">
                        ${imageHTML(row.image, 'track-item-cover', row.imageId)}
                        <div class="track-item-info">
                            <div class="track-item-details">
                                <div class="title">${title}</div>
                                <div class="artist">${escapeHtml(row.artist)}</div>
                            </div>
                        </div>
                        <div class="track-item-note">${escapeHtml(row.note)}</div>
                    </div>`;
            }
            return `
                <div class="card ${kind === 'artist' ? 'artist' : ''}" data-index="${index}">
                    <div class="card-image-wrapper">${imageHTML(row.image, 'card-image', row.imageId)}</div>
                    <div class="card-info">
                        <div class="card-text">
                            <h3 class="card-title">${title}</h3>
                            <p class="card-subtitle">${escapeHtml(row.note)}</p>
                        </div>
                    </div>
                </div>`;
        })
        .join('');

    attachImageFallbacks(container);
    container.querySelectorAll('[data-index]').forEach((element) => {
        const { name, artist } = rows[Number(element.dataset.index)];
        element.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            void openLastFmItem(kind, name, artist);
        });
        // These items are not in the catalogue yet, so the track and card menus cannot act on them
        element.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });
    });
    byId(`profile-${id}-section`).hidden = false;

    for (const row of rows) {
        if (row.image) continue;
        const cover = await findFallbackCover(kind, row.name, row.artist);
        if (cover) byId(row.imageId)?.setAttribute('src', cover);
    }
}

/** Fills the profile page. The router shows the page first through `ui.showPage('profile')`. */
export async function loadProfile(username) {
    const banner = byId('profile-banner');
    const avatar = byId('profile-avatar');
    const displayName = byId('profile-display-name');
    const website = byId('profile-website');
    const lastfm = byId('profile-lastfm');

    banner.hidden = true;
    avatar.src = FALLBACK_IMAGE;
    displayName.textContent = 'Loading…';
    byId('profile-username').textContent = `@${username}`;
    byId('profile-about').textContent = '';
    byId('profile-playlists-section').hidden = true;
    website.hidden = true;
    lastfm.hidden = true;
    editProfileBtn.hidden = true;
    renderStatus('');
    renderFavoriteAlbums([]);
    for (const { id } of LASTFM_SECTIONS) {
        byId(`profile-${id}-section`).hidden = true;
        byId(`profile-${id}-container`).innerHTML = '';
    }

    const profile = await syncManager.getProfile(username);
    if (!profile) {
        displayName.textContent = 'User Not Found';
        byId('profile-about').textContent = 'Check the Username in the Link and Try Again.';
        return;
    }

    displayName.textContent = profile.display_name || username;
    const bannerUrl = sanitizeHttpUrl(profile.banner);
    if (bannerUrl) {
        banner.style.backgroundImage = `url("${bannerUrl}")`;
        banner.hidden = false;
    }
    if (profile.avatar_url) avatar.src = sanitizeCoverUrl(profile.avatar_url);
    byId('profile-about').textContent = profile.about || '';

    const websiteUrl = sanitizeHttpUrl(profile.website);
    if (websiteUrl) {
        website.href = websiteUrl;
        website.hidden = false;
    }

    renderStatus(profile.status);
    renderFavoriteAlbums(profile.favorite_albums);

    if (profile.lastfm_username && profile.privacy?.lastfm !== 'private') {
        lastfm.href = `https://last.fm/user/${encodeURIComponent(profile.lastfm_username)}`;
        lastfm.hidden = false;
        for (const config of LASTFM_SECTIONS) {
            renderLastFmSection(config, profile.lastfm_username).catch((error) =>
                console.error(`Failed to load Last.fm ${config.id}:`, error)
            );
        }
    }

    const currentUser = await syncManager.getUserData();
    const isOwner = currentUser?.profile?.username === username;
    editProfileBtn.hidden = !isOwner;

    if (profile.privacy?.playlists !== 'private' || isOwner) {
        byId('profile-playlists-section').hidden = false;
        renderPlaylists(profile.user_playlists, isOwner);
    }
}

export async function openEditProfile() {
    const data = await syncManager.getUserData();
    if (!data?.profile) return;
    const p = data.profile;

    editUsername.value = p.username || '';
    showUsernameError('');
    editDisplayName.value = p.display_name || '';
    resetAvatarControl(p.avatar_url);
    resetBannerControl(p.banner);

    editStatusJson.value = p.status || '';
    editStatusSearch.value = '';
    if (p.status) {
        try {
            showStatusPreview(JSON.parse(p.status));
        } catch {
            hideStatusPreview();
            editStatusSearch.value = p.status;
        }
    } else {
        hideStatusPreview();
    }

    currentFavoriteAlbums = [...(p.favorite_albums || [])];
    renderEditFavoriteAlbums();
    editFavoriteAlbumsSearch.value = '';
    editFavoriteAlbumsResults.hidden = true;

    editAbout.value = p.about || '';
    editWebsite.value = p.website || '';
    editLastfm.value = p.lastfm_username || '';

    privacyPlaylists.checked = p.privacy?.playlists !== 'private';
    privacyLastfm.checked = p.privacy?.lastfm !== 'private';

    editProfileModal.classList.add('active');
}

function showUsernameError(message) {
    usernameError.textContent = message;
    usernameError.hidden = !message;
    editUsername.setAttribute('aria-invalid', String(!!message));
    if (message) editUsername.focus();
}

async function saveProfile() {
    const newUsername = editUsername.value.trim();
    if (!newUsername) {
        showUsernameError('Enter a Username.');
        return;
    }

    const currentUser = await syncManager.getUserData();
    if (currentUser.profile.username !== newUsername && (await syncManager.isUsernameTaken(newUsername))) {
        showUsernameError('That Username Is Taken. Try Another One.');
        return;
    }

    showUsernameError('');
    saveProfileBtn.disabled = true;
    setButtonLabel(saveProfileBtn, 'Saving…');

    try {
        await syncManager.updateProfile({
            username: newUsername,
            display_name: editDisplayName.value.trim(),
            avatar_url: editAvatar.value.trim(),
            banner: editBanner.value.trim(),
            status: editStatusJson.value.trim() || editStatusSearch.value.trim(),
            about: editAbout.value.trim(),
            website: editWebsite.value.trim(),
            favorite_albums: currentFavoriteAlbums,
            lastfm_username: editLastfm.value.trim(),
            privacy: {
                playlists: privacyPlaylists.checked ? 'public' : 'private',
                lastfm: privacyLastfm.checked ? 'public' : 'private',
            },
        });
        editProfileModal.classList.remove('active');

        const path = `/user/@${newUsername}`;
        if (window.location.pathname === path) await loadProfile(newUsername);
        else navigate(path);
    } catch (error) {
        console.error('Failed to save profile:', error);
        showNotification('Your Profile Could Not Be Saved. Check Your Connection and Try Again.', 'error');
    } finally {
        saveProfileBtn.disabled = false;
        setButtonLabel(saveProfileBtn, 'Save Profile');
    }
}

editProfileBtn.addEventListener('click', openEditProfile);
byId('edit-profile-cancel').addEventListener('click', () => editProfileModal.classList.remove('active'));
saveProfileBtn.addEventListener('click', saveProfile);

byId('view-my-profile-btn').addEventListener('click', async () => {
    const data = await syncManager.getUserData();
    if (data?.profile?.username) {
        navigate(`/user/@${data.profile.username}`);
    } else {
        await openEditProfile();
    }
});

function showStatusPreview(data) {
    byId('status-preview-img').src = sanitizeCoverUrl(data.image);
    byId('status-preview-title').textContent = data.title;
    byId('status-preview-subtitle').textContent = data.subtitle;
    statusPreview.hidden = false;
    editStatusSearch.hidden = true;
}

function hideStatusPreview() {
    statusPreview.hidden = true;
    editStatusSearch.hidden = false;
    editStatusJson.value = '';
}

byId('clear-status-btn').addEventListener('click', () => {
    hideStatusPreview();
    editStatusSearch.value = '';
    editStatusSearch.focus();
});

/** Builds one selectable search result for the status and favorite album pickers. */
function createSearchResult({ image, title, subtitle, onSelect }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'search-result-item media-row';
    button.innerHTML = `
        ${imageHTML(image, 'media-row-image')}
        <span class="media-row-text">
            <span class="media-row-title">${escapeHtml(title)}</span>
            <span class="media-row-subtitle">${escapeHtml(subtitle)}</span>
        </span>`;
    button.addEventListener('click', onSelect);
    return button;
}

const performStatusSearch = debounce(async (query) => {
    if (!query) {
        statusSearchResults.hidden = true;
        return;
    }

    try {
        const [tracks, albums] = await Promise.all([
            api.searchTracks(query, { limit: 3 }),
            api.searchAlbums(query, { limit: 3 }),
        ]);

        const createItem = (item, type) => {
            const title = String(item.title || '');
            const artist = String(item.artist?.name || 'Unknown Artist');
            const image = sanitizeCoverUrl(api.getCoverUrl(item.album?.cover || item.cover));
            return createSearchResult({
                image,
                title,
                subtitle: `${type === 'track' ? 'Song' : 'Album'} • ${artist}`,
                onSelect: () => {
                    const data = {
                        type,
                        id: item.id,
                        text: `${title} - ${artist}`,
                        title,
                        subtitle: artist,
                        image,
                        link: `/${type}/${item.id}`,
                    };
                    editStatusJson.value = JSON.stringify(data);
                    showStatusPreview(data);
                    statusSearchResults.hidden = true;
                },
            });
        };

        statusSearchResults.replaceChildren(
            ...tracks.items.map((track) => createItem(track, 'track')),
            ...albums.items.map((album) => createItem(album, 'album'))
        );
        statusSearchResults.hidden = !statusSearchResults.children.length;
    } catch (error) {
        console.error('Status search failed:', error);
    }
}, 300);

editStatusSearch.addEventListener('input', () => performStatusSearch(editStatusSearch.value.trim()));
document.addEventListener('click', (e) => {
    if (!e.target.closest('.status-picker-container')) {
        statusSearchResults.hidden = true;
        editFavoriteAlbumsResults.hidden = true;
    }
});

function renderEditFavoriteAlbums() {
    editFavoriteAlbumsList.innerHTML = currentFavoriteAlbums
        .map(
            (album, index) => `
        <div class="panel">
            <div class="media-row"${coverQueryAttr(album)}>
                ${imageHTML(api.getCoverUrl(album.cover), 'media-row-image')}
                <div class="media-row-text">
                    <div class="media-row-title">${escapeHtml(album.title)}</div>
                    <div class="media-row-subtitle">${escapeHtml(album.artist)}</div>
                </div>
                <button type="button" class="btn-icon remove-album-btn" data-index="${index}" aria-label="Remove ${escapeHtml(album.title)}">${SVG_CLOSE(18)}</button>
            </div>
            <textarea class="text-input album-description-input" data-index="${index}" rows="2" aria-label="Why ${escapeHtml(album.title)} Is a Favorite" placeholder="Why Is This a Favorite?">${escapeHtml(album.description || '')}</textarea>
        </div>`
        )
        .join('');

    editFavoriteAlbumsList.querySelectorAll('.remove-album-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            currentFavoriteAlbums.splice(Number(btn.dataset.index), 1);
            renderEditFavoriteAlbums();
        });
    });

    editFavoriteAlbumsList.querySelectorAll('.album-description-input').forEach((input) => {
        input.addEventListener('input', () => {
            currentFavoriteAlbums[Number(input.dataset.index)].description = input.value;
        });
    });

    const isFull = currentFavoriteAlbums.length >= MAX_FAVORITE_ALBUMS;
    editFavoriteAlbumsSearch.disabled = isFull;
    editFavoriteAlbumsSearch.placeholder = isFull ? 'Remove an Album to Add Another' : 'Search for an Album';
}

const performFavoriteAlbumSearch = debounce(async (query) => {
    if (!query || currentFavoriteAlbums.length >= MAX_FAVORITE_ALBUMS) {
        editFavoriteAlbumsResults.hidden = true;
        return;
    }

    try {
        const results = await api.searchAlbums(query, { limit: 5 });
        editFavoriteAlbumsResults.replaceChildren(
            ...results.items.map((album) => {
                const artist = album.artist?.name || 'Unknown Artist';
                return createSearchResult({
                    image: api.getCoverUrl(album.cover),
                    title: album.title,
                    subtitle: artist,
                    onSelect: () => {
                        currentFavoriteAlbums.push({
                            id: album.id,
                            title: album.title,
                            artist,
                            cover: album.cover,
                            description: '',
                        });
                        renderEditFavoriteAlbums();
                        editFavoriteAlbumsSearch.value = '';
                        editFavoriteAlbumsResults.hidden = true;
                    },
                });
            })
        );
        editFavoriteAlbumsResults.hidden = !results.items.length;
    } catch (error) {
        console.error('Album search failed:', error);
    }
}, 300);

editFavoriteAlbumsSearch.addEventListener('input', () =>
    performFavoriteAlbumSearch(editFavoriteAlbumsSearch.value.trim())
);

function getLastFmImage(images) {
    if (!images) return null;
    const candidates = Array.isArray(images) ? images : [images];
    // Last.fm serves these two files when it has no artwork
    const placeholders = ['2a96cbd8b46e442fc41c2b86b821562f', 'c6f59c1e5e7240a4c0d427abd71f3dbb'];
    const usable = candidates.filter(
        (image) => image['#text'] && !placeholders.some((placeholder) => image['#text'].includes(placeholder))
    );
    for (const size of ['extralarge', 'large', 'medium', 'small']) {
        const match = usable.find((image) => image.size === size);
        if (match) return match['#text'];
    }
    return usable[0]?.['#text'] || null;
}
