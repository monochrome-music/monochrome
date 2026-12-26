import { setPageMeta } from '../../pageMeta.js';
import { TRACKLIST_HEADER_HTML } from '../trackRows.js';
import { db } from '../../db.js';
import { contentBlockingSettings, recentActivityManager } from '../../storage.js';
import { formatDuration, formatTime, calculateTotalDuration } from '../../duration.js';
import { escapeHtml, formatCount } from '../../text.js';
import { createQualityBadgeHTML, getTrackArtistsHTML } from '../../trackMarkup.js';
import { hasExplicitContent, getTrackArtists } from '../../trackMetadata.js';
import { playTracks } from '../../collectionActions.js';

/** Album, mix, and single track pages. */
export const albumPage = {
    async renderAlbumPage(albumId, provider = null) {
        await this.showPage('album');

        const imageEl = document.getElementById('album-detail-image');
        const titleEl = document.getElementById('album-detail-title');
        const metaEl = document.getElementById('album-detail-meta');
        const artistEl = document.getElementById('album-detail-producer');
        const tracklistContainer = document.getElementById('album-detail-tracklist');
        const relatedSections = ['more-albums', 'eps', 'similar-artists', 'similar-albums'].map((name) =>
            document.getElementById(`album-section-${name}`)
        );

        this.showDetailSkeleton(imageEl, titleEl, [artistEl, metaEl]);
        relatedSections.forEach((section) => {
            section.style.display = 'none';
        });
        tracklistContainer.innerHTML = `${TRACKLIST_HEADER_HTML}${this.createSkeletonTracks(10)}`;

        try {
            if (!provider && /^\d{1,12}$/.test(String(albumId))) {
                const hint = await db.getFavorite('album', albumId);
                const resolved = await this.api.resolveLegacyAlbum(albumId, hint).catch(() => null);
                if (resolved && resolved !== albumId) {
                    window.history.replaceState(window.history.state, '', `/album/${resolved}`);
                    albumId = resolved;
                }
            }
            const { album, tracks } = await this.api.getAlbum(albumId, provider);
            this.currentAlbumId = albumId;
            this.markLocalPage(titleEl, album);

            if (
                contentBlockingSettings.shouldHideAlbum(album) ||
                (tracks.length > 0 && tracks.every((track) => contentBlockingSettings.shouldHideTrack(track)))
            ) {
                await this.renderUnavailablePage();
                return;
            }

            await this.setDetailCover(imageEl, this.api.getCoverUrl(album.cover), album.videoCoverUrl);
            if (album.cover) await this.extractAndApplyColor(this.api.getCoverUrl(album.cover, '80'));

            document.getElementById('album-detail-type').textContent =
                album.type === 'EP' ? 'EP' : album.type === 'SINGLE' ? 'Single' : 'Album';
            titleEl.innerHTML = `${escapeHtml(album.title)} ${hasExplicitContent(album) ? this.createExplicitBadge() : ''}`;
            artistEl.innerHTML = `<a href="/artist/${album.artist.id}">${escapeHtml(album.artist.name)}</a>`;

            const releaseDate = new Date(album.releaseDate || NaN);
            metaEl.textContent = [
                Number.isNaN(releaseDate.getTime())
                    ? ''
                    : releaseDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
                formatCount(tracks.length, 'Track'),
                formatDuration(calculateTotalDuration(tracks)),
                tracks.find((track) => track.copyright)?.copyright,
            ]
                .filter(Boolean)
                .join(' • ');

            tracks.sort((a, b) => {
                const discA = a.volumeNumber ?? a.discNumber ?? 1;
                const discB = b.volumeNumber ?? b.discNumber ?? 1;
                return discA - discB || a.trackNumber - b.trackNumber;
            });
            await this.setupListControls('album-detail-tracklist', {
                key: 'album',
                items: tracks,
                noun: 'Tracks',
                orderLabel: 'Album Order',
                render: async (shown) => {
                    tracklistContainer.innerHTML = TRACKLIST_HEADER_HTML;
                    await this.renderListWithTracks(tracklistContainer, shown, false, true, true, {
                        artist: album.artist,
                    });
                },
            });

            if (!album.isLocal) recentActivityManager.addAlbum(album);
            await this.setHeaderLike('like-album-btn', 'album', album);
            this.setHeaderMenu('album-menu-btn', 'album', album);
            setPageMeta({
                title: `${album.title} by ${album.artist.name}`,
                description: `Listen to ${album.title} by ${album.artist.name}: ${metaEl.textContent}.`,
                image: this.api.getCoverUrl(album.cover, '1280'),
                type: 'music.album',
            });

            const renderSection = (name, items, type, title) => {
                if (!items?.length || this.currentAlbumId !== albumId) return;
                if (title) document.getElementById(`album-title-${name}`).textContent = title;
                const context = title ? { artist: album.artist } : {};
                this.renderCards(document.getElementById(`album-detail-${name}`), items, type, '', context);
                document.getElementById(`album-section-${name}`).style.display = '';
            };
            const otherReleases = (items) =>
                (items || [])
                    .filter((item) => item.id != album.id)
                    .filter((item, index, all) => index === all.findIndex((other) => other.title === item.title))
                    .slice(0, 12);

            const warn = (error) => console.warn('Failed to load related releases:', error);
            void this.api
                .getArtist(album.artist.id)
                .then((artist) => {
                    renderSection(
                        'more-albums',
                        otherReleases(artist.albums),
                        'album',
                        `More Albums From ${album.artist.name}`
                    );
                    renderSection(
                        'eps',
                        otherReleases(artist.eps),
                        'album',
                        `EPs and Singles From ${album.artist.name}`
                    );
                })
                .catch(warn);
            if (album.isLocal) return;
            void this.api
                .getSimilarArtists(album.artist.id)
                .then((similar) =>
                    renderSection('similar-artists', contentBlockingSettings.filterArtists(similar || []), 'artist')
                )
                .catch(warn);
            void this.api
                .getSimilarAlbums(albumId)
                .then((similar) =>
                    renderSection('similar-albums', contentBlockingSettings.filterAlbums(similar || []), 'album')
                )
                .catch(warn);
        } catch (error) {
            if (await this.openMovedItem('album', albumId)) return;
            this.showDetailError('Album', error, titleEl, [artistEl, metaEl], tracklistContainer);
        }
    },

    async renderMixPage(mixId, provider = null) {
        await this.showPage('mix');

        const imageEl = document.getElementById('mix-detail-image');
        const titleEl = document.getElementById('mix-detail-title');
        const metaEl = document.getElementById('mix-detail-meta');
        const descEl = document.getElementById('mix-detail-description');
        const tracklistContainer = document.getElementById('mix-detail-tracklist');

        this.showDetailSkeleton(imageEl, titleEl, [metaEl, descEl]);
        tracklistContainer.innerHTML = `${TRACKLIST_HEADER_HTML}${this.createSkeletonTracks(10, true)}`;

        try {
            const { mix, tracks } = await this.api.getMix(mixId, provider);
            this.currentMixId = mixId;

            const firstTrack = tracks[0];
            const firstCover = firstTrack?.album?.cover;
            await this.setDetailCover(
                imageEl,
                mix.cover || (firstCover ? this.api.getCoverUrl(firstCover) : '/images/cover_placeholder.svg'),
                mix.cover ? null : firstTrack?.videoUrl || firstTrack?.videoCoverUrl || firstTrack?.album?.videoCoverUrl
            );
            await this.extractAndApplyColor(mix.cover || (firstCover && this.api.getCoverUrl(firstCover, '160')));

            titleEl.textContent = mix.title || 'Mix';
            metaEl.textContent = `${formatCount(tracks.length, 'Track')} • ${formatDuration(calculateTotalDuration(tracks))}`;
            descEl.textContent = mix.subTitle || '';

            const controls = await this.setupListControls('mix-detail-tracklist', {
                key: 'mix',
                items: tracks,
                noun: 'Tracks',
                orderLabel: 'Mix Order',
                render: async (shown) => {
                    tracklistContainer.innerHTML = TRACKLIST_HEADER_HTML;
                    await this.renderListWithTracks(tracklistContainer, shown, true, true);
                },
            });

            document.getElementById('play-mix-btn').onclick = () => void playTracks(controls.shown);
            recentActivityManager.addMix(mix);
            await this.setHeaderLike('like-mix-btn', 'mix', mix);
            setPageMeta({ title: mix.title || 'Mix', description: mix.subTitle || undefined, index: false });
        } catch (error) {
            this.showDetailError('Mix', error, titleEl, [metaEl, descEl], tracklistContainer);
        }
    },

    async renderTrackPage(trackId, provider = null) {
        await this.showPage('track');

        const imageEl = document.getElementById('track-detail-image');
        const titleEl = document.getElementById('track-detail-title');
        const metaEl = document.getElementById('track-detail-meta');
        const albumSection = document.getElementById('track-album-section');
        const albumTracksContainer = document.getElementById('track-detail-album-tracks');
        const similarSection = document.getElementById('track-similar-section');
        const similarTracksContainer = document.getElementById('track-detail-similar-tracks');

        this.showDetailSkeleton(imageEl, titleEl, [metaEl]);
        albumSection.style.display = 'none';
        similarSection.style.display = 'none';

        try {
            const track = await this.api.getTrackMetadata(trackId);
            this.currentTrackPageId = track.id;

            if (contentBlockingSettings.shouldHideTrack(track)) {
                await this.renderUnavailablePage();
                return;
            }

            const videoCoverUrl = track.videoUrl || track.videoCoverUrl || track.album?.videoCoverUrl || null;

            if (!videoCoverUrl && track.type === 'video') {
                this.api
                    .getVideoStreamUrl(track.id)
                    .then(async (url) => {
                        if (url) {
                            track.videoUrl = url;
                            await this.renderTrackPage(trackId, provider);
                        }
                    })
                    .catch(() => {});
            }

            await this.setDetailCover(
                imageEl,
                this.api.getCoverUrl(track.image || track.cover || track.album?.cover),
                videoCoverUrl
            );
            if (track.album?.cover) await this.extractAndApplyColor(this.api.getCoverUrl(track.album.cover, '80'));

            const explicitBadge = hasExplicitContent(track) ? this.createExplicitBadge() : '';
            titleEl.innerHTML = `${escapeHtml(track.title)} ${explicitBadge} ${createQualityBadgeHTML(track)}`;
            const releaseYear = new Date(track.album?.releaseDate || NaN).getFullYear();
            metaEl.innerHTML = [
                getTrackArtistsHTML(track),
                track.album ? `<a href="/album/${track.album.id}">${escapeHtml(track.album.title)}</a>` : '',
                releaseYear || '',
            ]
                .filter(Boolean)
                .join(' • ');

            // Links copied with a time start playback there
            const startTime = Math.max(0, Number(new URLSearchParams(window.location.search).get('t')) || 0);
            const playButton = document.getElementById('play-track-btn');
            playButton.querySelector('span').textContent = startTime ? `Play From ${formatTime(startTime)}` : 'Play';
            playButton.onclick = () => void playTracks([track], { startTime });
            await this.setHeaderLike('like-track-btn', 'track', track);

            const albumRequest = track.album?.id ? this.api.getAlbum(track.album.id) : Promise.resolve({ tracks: [] });
            const recommendationRequest = track.isLocal
                ? Promise.resolve([])
                : this.api.getRecommendedTracksForPlaylist([track], 12);
            const [albumResult, recommendationResult] = await Promise.allSettled([albumRequest, recommendationRequest]);

            if (this.currentPage !== 'track' || this.currentTrackPageId !== track.id) return;

            const albumTracks = albumResult.status === 'fulfilled' ? albumResult.value?.tracks || [] : [];
            if (albumResult.status === 'rejected') {
                console.warn('Failed to load more tracks from album:', albumResult.reason);
            } else if (albumTracks.length > 0) {
                albumSection.style.display = '';
                await this.renderListWithTracks(albumTracksContainer, albumTracks, false, false, false, {
                    artist: track.artist || track.artists?.[0],
                });
            }

            if (recommendationResult.status === 'rejected') {
                console.warn('Failed to load similar tracks:', recommendationResult.reason);
            } else {
                const excludedIds = new Set([track.id, ...albumTracks.map((albumTrack) => albumTrack.id)].map(String));
                const recommendations = contentBlockingSettings
                    .filterTracks(recommendationResult.value || [])
                    .filter((recommendedTrack) => !excludedIds.has(String(recommendedTrack.id)))
                    .slice(0, 10);
                if (recommendations.length > 0) {
                    similarSection.style.display = '';
                    await this.renderListWithTracks(similarTracksContainer, recommendations, true);
                }
            }

            setPageMeta({
                title: `${track.title} by ${getTrackArtists(track)}`,
                description: `Listen to ${track.title} by ${getTrackArtists(track)}${track.album?.title ? ` from ${track.album.title}` : ''}, with synced lyrics and similar songs.`,
                image: this.api.getCoverUrl(track.image || track.cover || track.album?.cover, '1280'),
                type: 'music.song',
            });
        } catch (error) {
            albumSection.style.display = '';
            this.showDetailError('Song', error, titleEl, [metaEl], albumTracksContainer);
        }
    },
};
