import { setPageMeta } from '../../pageMeta.js';
import { podcastsAPI } from '../../podcasts-api.js';
import { formatCount, escapeHtml } from '../../text.js';
import { createPlaceholder } from '../../trackMarkup.js';
import { COVER_FALLBACK } from '../mediaCards.js';
import { toPlainText } from './detailHeader.js';
import { cardSettings } from '../../storage.js';

/** Podcast browsing, show pages, and search results. */
export const podcastPages = {
    async renderPodcastsBrowsePage() {
        await this.showPage('podcasts-browse');
        const container = document.getElementById('podcasts-trending-container');
        container.innerHTML = this.createSkeletonCards(12);

        try {
            const { items } = await podcastsAPI.getTrendingPodcasts({ max: 24 });
            await this.setupListControls('podcasts-trending-container', {
                key: 'podcasts',
                items,
                noun: 'Podcasts',
                orderLabel: 'Trending',
                render: (shown) => this.renderCards(container, shown, 'podcast', 'No Trending Podcasts Right Now.'),
            });
        } catch (error) {
            console.error('Failed to load trending podcasts:', error);
            container.innerHTML = createPlaceholder('Podcasts Did Not Load. Check Your Connection and Try Again.');
        }
    },

    async renderPodcastPage(podcastId) {
        this.cleanupPodcastState();
        await this.showPage('podcasts');

        this.podcastState = {
            id: podcastId,
            episodes: [],
            offset: 0,
            hasMore: true,
            isLoading: false,
        };

        const nameEl = document.getElementById('podcasts-detail-name');
        const metaEl = document.getElementById('podcasts-detail-meta');
        const imageEl = document.getElementById('podcasts-detail-image');
        const episodesContainer = document.getElementById('podcasts-episodes-container');

        const aboutEl = document.getElementById('podcasts-detail-about');
        this.showDetailSkeleton(imageEl, nameEl, [metaEl, aboutEl]);
        episodesContainer.innerHTML = this.createSkeletonTracks(8, true);

        try {
            const podcastResult = await podcastsAPI.getPodcastById(podcastId);

            if (!podcastResult) throw new Error('Podcast not found');
            nameEl.textContent = podcastResult.title;
            metaEl.textContent = [podcastResult.author, formatCount(podcastResult.episodeCount || 0, 'Episode')]
                .filter(Boolean)
                .join(' • ');
            imageEl.src = podcastResult.image || COVER_FALLBACK;
            aboutEl.textContent = toPlainText(podcastResult.description);
            this.podcastState.podcastTitle = podcastResult.title;

            setPageMeta({
                title: podcastResult.title,
                description: `Listen to every episode of ${podcastResult.title} in the browser.`,
            });

            episodesContainer.innerHTML = '';
            await this.loadAllPodcastEpisodes();
        } catch (error) {
            this.showDetailError('Podcast', error, nameEl, [metaEl, aboutEl], episodesContainer);
        }
    },

    async loadAllPodcastEpisodes() {
        this.podcastState.isLoading = true;
        const episodesContainer = document.getElementById('podcasts-episodes-container');
        episodesContainer.innerHTML = this.createSkeletonTracks(8, true);

        try {
            const result = await podcastsAPI.getPodcastEpisodes(this.podcastState.id, {
                max: 10000,
            });

            this.podcastState.episodes = result.items;
            this.podcastState.hasMore = false;

            const podcastTitle = this.podcastState.podcastTitle || 'Unknown Podcast';
            const tracks = result.items.map((ep) => this.transformPodcastEpisodeToTrack(ep, podcastTitle));
            await this.setupListControls('podcasts-episodes-container', {
                key: 'podcast-episodes',
                items: tracks,
                noun: 'Episodes',
                render: (shown) => this.renderListWithTracks(episodesContainer, shown, true),
                defaultSort: { field: 'published', isDescending: true },
            });

            const playBtn = document.getElementById('play-podcasts-btn');
            if (playBtn && result.items.length > 0) {
                playBtn.onclick = () => {
                    const tracksToPlay = this.podcastState.episodes.map((ep) =>
                        this.transformPodcastEpisodeToTrack(ep, podcastTitle)
                    );
                    if (this.player) {
                        this.player.setQueue(tracksToPlay, 0);
                        this.player.playTrackFromQueue();
                    }
                };
            }
        } catch (error) {
            console.error('Failed to load podcast episodes:', error);
            episodesContainer.innerHTML = createPlaceholder('Episodes Did Not Load. Reload the Page to Try Again.');
        }

        this.podcastState.isLoading = false;
    },

    async renderPodcastSearchResults(query) {
        const podcastsContainer = document.getElementById('search-podcasts-container');
        podcastsContainer.innerHTML = this.createSkeletonCards(12);

        try {
            const { items } = await podcastsAPI.searchPodcasts(query, { max: 20 });
            await this._renderSearchCards(items, 'podcast', 'No Podcasts Found.');
        } catch (error) {
            console.error('Podcast search failed:', error);
            podcastsContainer.innerHTML = createPlaceholder(
                'Search Did Not Load. Check Your Connection and Try Again.'
            );
        }
    },

    createPodcastCardHTML(podcast) {
        return this.createBaseCardHTML({
            type: 'podcast',
            id: podcast.id,
            href: `/podcasts/${podcast.id}`,
            title: escapeHtml(podcast.title || 'Unknown Podcast'),
            subtitle: escapeHtml(podcast.author || ''),
            imageHTML: this.getCoverHTML(null, '', 'card-image', 'lazy', null, 'album', podcast.image),
            isCompact: cardSettings.isCompactAlbum(),
            hasPlay: false,
            hasMenu: false,
        });
    },

    transformPodcastEpisodeToTrack(episode, podcastTitle = 'Unknown Podcast') {
        return {
            id: `podcast_${episode.id}`,
            title: episode.title,
            artist: { id: null, name: podcastTitle },
            artists: [{ id: null, name: podcastTitle }],
            album: {
                id: null,
                title: podcastTitle,
                cover: episode.image || episode.feedImage || '',
            },
            duration: episode.duration,
            explicit: episode.explicit,
            dateAdded: episode.datePublished,
            isPodcast: true,
            enclosureUrl: episode.enclosureUrl,
            enclosureType: episode.enclosureType,
            enclosureLength: episode.enclosureLength,
            episodeNumber: episode.episode,
            episodeType: episode.episodeType,
            season: episode.season,
            description: episode.description,
            podcastEpisode: episode,
        };
    },
};
