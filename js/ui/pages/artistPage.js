import { contentBlockingSettings, recentActivityManager } from '../../storage.js';
import { setPageMeta } from '../../pageMeta.js';
import { createModal } from '../../modal.js';
import { escapeHtml } from '../../text.js';
import { trackDataStore } from '../../trackMetadata.js';
import { navigate } from '../../navigation.js';
import { renderSocialLinksHTML } from '../../social-links.js';
import { db } from '../../db.js';
import { findTrackerArtistByName, getArtistUnreleasedProjects, renderProjectCards } from '../../tracker.js';
import { showNotification } from '../../notifications.js';

/** Artist page and its tabs. */
export const artistPage = {
    async renderArtistPage(artistId, provider = null) {
        if (contentBlockingSettings?.isHardcodedBlockedArtist(artistId)) {
            await this.renderUnavailablePage();
            return;
        }
        await this.showPage('artist');
        this.currentArtistId = artistId;

        const imageEl = document.getElementById('artist-detail-image');
        const nameEl = document.getElementById('artist-detail-name');
        const metaEl = document.getElementById('artist-detail-meta');
        const socialsEl = document.getElementById('artist-detail-socials');
        const bioEl = document.getElementById('artist-detail-bio');
        const tracksContainer = document.getElementById('artist-detail-tracks');
        const inLibraryContainer = document.getElementById('artist-detail-in-library');
        const inLibrarySection = document.getElementById('artist-section-in-library');
        const videosSection = document.getElementById('artist-section-videos');
        const setTabVisible = (name, isVisible) => {
            document.querySelector(`.artist-tab[data-artist-tab="${name}"]`).hidden = !isVisible;
        };

        this.setupArtistTabs();
        this.showDetailSkeleton(imageEl, nameEl, [metaEl, socialsEl]);
        ['albums', 'eps', 'similar', 'about'].forEach((name) => setTabVisible(name, false));
        bioEl.hidden = true;
        inLibrarySection.style.display = 'none';
        inLibraryContainer.hidden = true;
        videosSection.style.display = 'none';
        document.getElementById('in-library-toggle').setAttribute('aria-expanded', 'false');
        document.getElementById('artist-section-load-unreleased').style.display = 'none';
        document.getElementById('artist-section-unreleased').style.display = 'none';
        tracksContainer.closest('.content-section').hidden = false;
        tracksContainer.innerHTML = this.createSkeletonTracks(5, true);

        let artist;
        try {
            artist = await this.api.getArtist(artistId, provider);
        } catch (error) {
            if (await this.openMovedItem('artist', artistId)) return;
            this.showDetailError('Artist', error, nameEl, [metaEl], tracksContainer);
            return;
        }

        this.markLocalPage(nameEl, artist);
        try {
            // Handle Biography
            if (bioEl && !artist.isLocal) {
                // Pre-define regex patterns for better performance
                const linkTypes = ['artist', 'album', 'track', 'playlist'];
                const regexCache = {
                    wimp: linkTypes.reduce((acc, type) => {
                        acc[type] = new RegExp(`\\[wimpLink ${type}Id="([a-f\\d-]+)"\\](.*?)\\[\\/wimpLink\\]`, 'g');
                        return acc;
                    }, {}),
                    legacy: linkTypes.reduce((acc, type) => {
                        acc[type] = new RegExp(`\\[${type}:([a-f\\d-]+)\\](.*?)\\[\\/${type}\\]`, 'g');
                        return acc;
                    }, {}),
                    doubleBracket: /\[\[(.*?)\|(.*?)\]\]/g,
                };

                const parseBio = (text) => {
                    if (!text) return '';

                    let parsed = text;

                    linkTypes.forEach((type) => {
                        parsed = parsed.replace(
                            regexCache.wimp[type],
                            (_m, id, name) =>
                                `<span class="bio-link" data-type="${type}" data-id="${id}">${name}</span>`
                        );
                        parsed = parsed.replace(
                            regexCache.legacy[type],
                            (_m, id, name) =>
                                `<span class="bio-link" data-type="${type}" data-id="${id}">${name}</span>`
                        );
                    });

                    parsed = parsed.replace(
                        regexCache.doubleBracket,
                        (_m, name, id) => `<span class="bio-link" data-type="artist" data-id="${id}">${name}</span>`
                    );

                    return parsed.replace(/\n/g, '<br>');
                };

                // Helper to strip tags for clean preview
                const stripBioTags = (text) => {
                    if (!text) return '';
                    let clean = text;
                    linkTypes.forEach((type) => {
                        // [wimpLink artistId="..."]Name[/wimpLink] -> Name
                        clean = clean.replace(regexCache.wimp[type], (_m, _id, name) => name);
                        // [artist:...]Name[/artist] -> Name
                        clean = clean.replace(regexCache.legacy[type], (_m, _id, name) => name);
                    });
                    // [[Name|ID]] -> Name
                    clean = clean.replace(regexCache.doubleBracket, (_m, name, _id) => name);
                    return clean;
                };

                const showBioModal = (bio) => {
                    const text = typeof bio === 'string' ? bio : bio.text;
                    const source = typeof bio === 'string' ? null : bio.source;
                    const { modal, close } = createModal({
                        title: `About ${artist.name}`,
                        size: 'lg',
                        content: `<div class="prose">${parseBio(text)}${source ? `<p class="form-hint">Source: ${escapeHtml(source)}</p>` : ''}</div>`,
                    });
                    modal.addEventListener('click', (event) => {
                        const { type, id } = event.target.closest('.bio-link')?.dataset || {};
                        if (!type || !id) return;
                        event.preventDefault();
                        close();
                        navigate(`/${type}/t/${id}`);
                    });
                };

                const renderBioPreview = (bio) => {
                    const text = stripBioTags(typeof bio === 'string' ? bio : bio.text);
                    if (!text) return;
                    const isLong = text.length > 400;
                    const paragraph = document.createElement('p');
                    paragraph.textContent = isLong ? `${text.slice(0, 400).trim()}…` : text;
                    bioEl.replaceChildren(paragraph);
                    if (isLong) {
                        const readMore = document.createElement('button');
                        readMore.type = 'button';
                        readMore.className = 'btn-secondary';
                        readMore.textContent = 'Read More';
                        readMore.addEventListener('click', () => showBioModal(bio));
                        bioEl.append(readMore);
                    }
                    bioEl.hidden = false;
                    setTabVisible('about', true);
                };

                if (artist.biography) {
                    renderBioPreview(artist.biography);
                } else {
                    // Try to fetch biography asynchronously
                    this.api
                        .getArtistBiography(artistId, provider)
                        .then((bio) => {
                            if (bio) renderBioPreview(bio);
                        })
                        .catch(() => {
                            /* ignore */
                        });
                }
            }

            const mixBtn = document.getElementById('artist-mix-btn');
            const mixId = artist.mixes?.ARTIST_MIX;
            mixBtn.style.display = mixId ? '' : 'none';
            mixBtn.onclick = () => navigate(`/mix/${mixId}`);

            (artist.isLocal ? Promise.resolve([]) : this.api.getSimilarArtists(artistId))
                .then((similar) => {
                    const artists = contentBlockingSettings.filterArtists(similar || []);
                    if (artists.length === 0 || this.currentArtistId !== artistId) return;
                    this.renderCards(document.getElementById('artist-detail-similar'), artists, 'artist');
                    setTabVisible('similar', true);
                })
                .catch((error) => console.warn('Failed to load similar artists:', error));

            imageEl.src = this.api.getArtistPictureUrl(artist.picture);
            nameEl.textContent = artist.name;

            // Purely cosmetic, so it runs in the background
            this.extractAndApplyColor(this.api.getArtistPictureUrl(artist.picture, '160')).catch(() => {});

            metaEl.textContent = [
                ...new Set((artist.artistRoles || []).map((role) => role.category).filter(Boolean)),
            ].join(' • ');

            socialsEl.innerHTML = '';
            if (!artist.isLocal) {
                this.api.getArtistSocials(artist.name).then((links) => {
                    if (links.length > 0) socialsEl.innerHTML = renderSocialLinksHTML(links);
                });
            }

            artist.tracks = contentBlockingSettings.filterTracks(artist.tracks);
            artist.albums = contentBlockingSettings.filterAlbums(artist.albums);
            if (artist.eps) artist.eps = contentBlockingSettings.filterAlbums(artist.eps);

            tracksContainer.closest('.content-section').hidden = !artist.tracks?.length;
            await this.setupListControls('artist-detail-tracks', {
                key: 'artist-tracks',
                items: artist.tracks || [],
                noun: 'Songs',
                orderLabel: artist.isLocal ? 'Album Order' : 'Most Popular',
                render: (shown) =>
                    this.renderListWithTracks(tracksContainer, shown, true, false, false, { artist, showAlbum: true }),
            });

            // "In your library" section: find liked tracks and playlist tracks for this artist
            if (inLibraryContainer && inLibrarySection) {
                const artistNameLower = (artist.name || '').toLowerCase();

                const isTrackByArtist = (track) => {
                    if (track.artists && Array.isArray(track.artists)) {
                        return track.artists.some(
                            (a) =>
                                a &&
                                ((artist.id && a.id === artist.id) ||
                                    (a.name && a.name.toLowerCase() === artistNameLower))
                        );
                    }
                    if (track.artist) {
                        if (typeof track.artist === 'object') {
                            if (artist.id && track.artist.id === artist.id) return true;
                            if (track.artist.name && track.artist.name.toLowerCase() === artistNameLower) return true;
                        } else if (typeof track.artist === 'string') {
                            if (track.artist.toLowerCase() === artistNameLower) return true;
                        }
                    }
                    return false;
                };

                const refreshInLibrary = async () => {
                    try {
                        const seenIds = new Set();
                        const libraryTracks = [];
                        const trackSourceMap = new Map(); // trackId -> Array<{ label, href }>

                        const addSource = (trackId, source) => {
                            if (!trackSourceMap.has(trackId)) {
                                trackSourceMap.set(trackId, []);
                            }
                            trackSourceMap.get(trackId).push(source);
                        };

                        // Get liked tracks
                        const likedTracks = await db.getFavorites('track');
                        for (const track of likedTracks) {
                            if (isTrackByArtist(track)) {
                                if (!seenIds.has(track.id)) {
                                    seenIds.add(track.id);
                                    libraryTracks.push(track);
                                }
                                addSource(track.id, { label: 'Liked Songs', href: '/library' });
                            }
                        }

                        // Get tracks from user playlists
                        const userPlaylists = await db.getPlaylists(true);
                        for (const playlist of userPlaylists) {
                            if (playlist.tracks && Array.isArray(playlist.tracks)) {
                                for (const track of playlist.tracks) {
                                    if (isTrackByArtist(track)) {
                                        if (!seenIds.has(track.id)) {
                                            seenIds.add(track.id);
                                            libraryTracks.push(track);
                                        }
                                        const label = playlist.name || playlist.title || 'Playlist';
                                        addSource(track.id, {
                                            label,
                                            href: `/userplaylist/${playlist.id}`,
                                        });
                                    }
                                }
                            }
                        }

                        // Sort alphabetically by title
                        libraryTracks.sort((a, b) => (a.title || '').localeCompare(b.title || ''));

                        if (libraryTracks.length > 0) {
                            inLibrarySection.style.display = 'block';
                            await this.renderListWithTracks(inLibraryContainer, libraryTracks, true);

                            // Say where each track is saved
                            inLibraryContainer.querySelectorAll('.track-item').forEach((row) => {
                                const sources = trackSourceMap.get(trackDataStore.get(row)?.id) || [];
                                row.querySelector('.track-item-details .artist').innerHTML = `In ${sources
                                    .map(({ label, href }) => `<a href="${href}">${escapeHtml(label)}</a>`)
                                    .join(', ')}`;
                            });
                        } else {
                            inLibrarySection.style.display = 'none';
                        }
                    } catch (err) {
                        console.warn('Failed to load library tracks for artist:', err);
                        inLibrarySection.style.display = 'none';
                    }
                };

                // Initial load: scans the whole library, and the section starts collapsed,
                // so run it in the background instead of blocking the rest of the page.
                refreshInLibrary()
                    .then(() => {
                        inLibraryContainer.hidden = true;
                    })
                    .catch(() => {});

                // Setup chevron toggle (once)
                const toggle = document.getElementById('in-library-toggle');
                if (toggle) {
                    toggle.onclick = () => {
                        const isOpen = !inLibraryContainer.hidden;
                        inLibraryContainer.hidden = isOpen;
                        toggle.setAttribute('aria-expanded', String(!isOpen));
                    };
                }

                // Real-time updates: refresh when favorites or playlists change
                let refreshTimeout;
                const debouncedRefresh = () => {
                    clearTimeout(refreshTimeout);
                    refreshTimeout = setTimeout(() => refreshInLibrary(), 300);
                };

                // Cleanup previous listeners before attaching new ones
                const cleanupOnNav = () => {
                    window.removeEventListener('favorites-changed', debouncedRefresh);
                    window.removeEventListener('playlist-tracks-changed', debouncedRefresh);
                    window.removeEventListener('popstate', cleanupOnNav);
                };
                cleanupOnNav();

                window.addEventListener('favorites-changed', debouncedRefresh);
                window.addEventListener('playlist-tracks-changed', debouncedRefresh);
                window.addEventListener('popstate', cleanupOnNav, { once: true });
            }

            this.setHeaderLike('like-artist-btn', 'artist', artist).catch(console.error);

            const eps = artist.eps || [];
            const videos = artist.videos || [];
            for (const [name, items, noun] of [
                ['albums', artist.albums, 'Albums'],
                ['eps', eps, 'EPs and Singles'],
            ]) {
                const containerId = `artist-detail-${name}`;
                await this.setupListControls(containerId, {
                    key: `artist-${name}`,
                    items,
                    noun,
                    orderLabel: 'Newest Releases',
                    render: (shown) =>
                        this.renderCards(document.getElementById(containerId), shown, 'album', '', { artist }),
                });
            }
            this.renderCards(document.getElementById('artist-detail-videos'), videos, 'video', '', { artist });
            setTabVisible('albums', artist.albums.length > 0);
            setTabVisible('eps', eps.length > 0);
            videosSection.style.display = videos.length > 0 ? '' : 'none';

            const trackerArtist = artist.isLocal ? null : findTrackerArtistByName(artist.name);
            if (trackerArtist) {
                const loadSection = document.getElementById('artist-section-load-unreleased');
                const loadBtn = document.getElementById('load-unreleased-btn');
                setTabVisible('about', true);
                loadSection.style.display = '';
                loadBtn.disabled = false;
                loadBtn.onclick = async () => {
                    loadBtn.disabled = true;
                    try {
                        const unreleased = await getArtistUnreleasedProjects(artist.name);
                        if (!unreleased?.eras.length) {
                            loadSection.style.display = 'none';
                            showNotification('This Artist Has No Unreleased Projects.');
                            return;
                        }
                        renderProjectCards(document.getElementById('artist-detail-unreleased'), unreleased, this);
                        document.getElementById('artist-section-unreleased').style.display = '';
                        loadSection.style.display = 'none';
                    } catch (error) {
                        console.error('Failed to load unreleased projects:', error);
                        showNotification('Unreleased Projects Did Not Load. Try Again.', 'error');
                        loadBtn.disabled = false;
                    }
                };
            }

            if (!artist.isLocal) recentActivityManager.addArtist(artist);

            setPageMeta({
                title: artist.name,
                description: `Listen to ${artist.name}: popular songs, albums, EPs, singles, videos, and similar artists.`,
                image: this.api.getArtistPictureUrl(artist.picture, '750'),
                type: 'profile',
            });
        } catch (error) {
            // Secondary sections failing must not wipe out content that already rendered.
            console.error('Failed to render artist page sections:', error);
        }
    },

    setupArtistTabs() {
        const page = document.getElementById('page-artist');
        const tabs = page.querySelectorAll('.artist-tab');
        const setActiveTab = (name) => {
            tabs.forEach((tab) => {
                const isActive = tab.dataset.artistTab === name;
                tab.classList.toggle('active', isActive);
                tab.setAttribute('aria-selected', String(isActive));
            });
            page.querySelectorAll('.artist-tab-panel').forEach((panel) => {
                panel.classList.toggle('active', panel.dataset.artistPanel === name);
            });
        };
        tabs.forEach((tab) => {
            tab.onclick = () => setActiveTab(tab.dataset.artistTab);
        });
        setActiveTab('overview');
    },
};
