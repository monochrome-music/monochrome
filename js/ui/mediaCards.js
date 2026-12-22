import { SVG_PLAY, SVG_MENU, SVG_LEFT_ARROW, SVG_RIGHT_ARROW } from '../icons.js';
import { coverQueryAttr } from '../covers.js';
import { cardSettings, contentBlockingSettings } from '../storage.js';
import { formatTime } from '../duration.js';
import { formatCount, escapeHtml } from '../text.js';
import { createPlaceholder } from '../trackMarkup.js';
import {
    hasExplicitContent,
    getTrackArtists,
    getTrackYearDisplay,
    getTrackTitle,
    getOtherArtists,
    isSameArtist,
    trackDataStore,
} from '../trackMetadata.js';

export const COVER_FALLBACK = '/images/cover_placeholder.svg';

/** Cards for albums, artists, playlists, mixes, videos, and tracks. */
export const mediaCards = {
    getCoverHTML(
        cover,
        alt,
        className = 'card-image',
        loading = 'eager',
        videoCoverUrl = null,
        type = 'album',
        directUrl = null
    ) {
        let size = '320';
        if (className === 'track-item-cover') {
            size = '80';
        } else if (type === 'artist') {
            size = '320';
        }

        const imageUrl =
            directUrl ||
            (type === 'artist' ? this.api.getArtistPictureUrl(cover, size) : this.api.getCoverUrl(cover, size)) ||
            COVER_FALLBACK;

        if (videoCoverUrl) {
            return `<video src="${videoCoverUrl}" poster="${imageUrl}" class="${className}" aria-label="${alt}" preload="metadata" playsinline muted></video>`;
        }

        const loadingAttr = loading === 'eager' ? ' fetchpriority="high"' : ` loading="${loading}"`;
        return `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${imageUrl}" class="${className}" alt="${alt}"${loadingAttr}>`;
    },

    // Every card has one layout: artwork with a play button, the title, and one menu button
    createBaseCardHTML({
        type,
        id,
        href,
        title,
        badge = '',
        subtitle,
        imageHTML,
        isCompact,
        hasPlay = true,
        hasMenu = true,
        extraAttributes = '',
        extraClasses = '',
    }) {
        const playHTML = hasPlay
            ? `<button type="button" class="play-btn card-play-btn" data-action="play-card" data-type="${type}" data-id="${id}" aria-label="Play" data-tooltip="Play">${SVG_PLAY(20)}</button>`
            : '';
        const menuHTML = hasMenu
            ? `<button type="button" class="btn-icon card-menu-btn" data-action="card-menu" data-type="${type}" data-id="${id}" aria-label="More Options" aria-haspopup="menu" aria-expanded="false" aria-controls="context-menu" data-tooltip="More Options">${SVG_MENU(20)}</button>`
            : '';

        return `
            <div class="card ${extraClasses} ${isCompact ? 'compact' : ''}" data-${type}-id="${id}" data-href="${href}" ${extraAttributes}>
                <div class="card-image-wrapper">
                    ${imageHTML}
                    ${playHTML}
                </div>
                <div class="card-info">
                    <div class="card-text">
                        <h3 class="card-title"><a href="${href}">${title}</a>${badge}</h3>
                        ${subtitle ? `<p class="card-subtitle">${subtitle}</p>` : ''}
                    </div>
                    ${menuHTML}
                </div>
            </div>
        `;
    },

    createPlaylistCardHTML(playlist) {
        const imageId = playlist.squareImage || playlist.image || playlist.uuid;
        const isCompact = cardSettings.isCompactAlbum();
        const trackCount = playlist.numberOfTracks || playlist.tracks?.length || 0;
        const subtitle =
            playlist.description ||
            (playlist.creator?.name ? `By ${playlist.creator.name}` : formatCount(trackCount, 'Track'));

        return this.createBaseCardHTML({
            type: 'playlist',
            id: playlist.uuid,
            href: playlist._href || `/playlist/${playlist.uuid}`,
            title: escapeHtml(playlist.title),
            subtitle: escapeHtml(subtitle),
            imageHTML: `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${this.api.getCoverUrl(imageId)}" alt="${escapeHtml(playlist.title)}" class="card-image" loading="lazy">`,
            isCompact,
            extraAttributes: coverQueryAttr(playlist).trim(),
        });
    },

    createFolderCardHTML(folder) {
        const imageSrc = folder.cover || '/images/folder_placeholder.svg';
        const isCompact = cardSettings.isCompactAlbum();
        const playlistCount = folder.playlists ? folder.playlists.length : 0;

        return this.createBaseCardHTML({
            type: 'folder',
            id: folder.id,
            href: `/folder/${folder.id}`,
            title: escapeHtml(folder.name),
            subtitle: formatCount(playlistCount, 'Playlist'),
            imageHTML: `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${imageSrc}" alt="${escapeHtml(folder.name)}" class="card-image" loading="lazy" onerror="this.src='/images/folder_placeholder.svg'">`,
            isCompact,
            hasPlay: false,
            hasMenu: false,
        });
    },

    createMixCardHTML(mix) {
        const imageSrc = mix.cover || '/images/cover_placeholder.svg';
        const description = mix.subTitle || mix.description || '';
        const isCompact = cardSettings.isCompactAlbum();

        return this.createBaseCardHTML({
            type: 'mix',
            id: mix.id,
            href: `/mix/${mix.id}`,
            title: escapeHtml(mix.title),
            subtitle: escapeHtml(description),
            imageHTML: `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${imageSrc}" alt="${escapeHtml(mix.title)}" class="card-image" loading="lazy">`,
            isCompact,
            extraAttributes: coverQueryAttr(mix).trim(),
        });
    },

    createUserPlaylistCardHTML(playlist, customSubtitle = null) {
        let imageHTML = '';
        if (playlist.cover) {
            imageHTML = this.getCoverHTML(
                playlist.cover,
                escapeHtml(playlist.name),
                'card-image',
                playlist._lazy === false ? 'eager' : 'lazy',
                null,
                'album'
            );
        } else {
            const tracks = playlist.tracks || [];
            let uniqueCovers = playlist.images || [];
            const seenCovers = new Set(uniqueCovers);

            if (uniqueCovers.length === 0) {
                for (const track of tracks) {
                    const cover = track.album?.cover;
                    if (cover && !seenCovers.has(cover)) {
                        seenCovers.add(cover);
                        uniqueCovers.push(cover);
                        if (uniqueCovers.length >= 4) break;
                    }
                }
            }

            if (uniqueCovers.length >= 2) {
                const count = Math.min(uniqueCovers.length, 4);
                const itemsClass = count < 4 ? `items-${count}` : '';
                const covers = uniqueCovers.slice(0, 4);
                imageHTML = `
                    <div class="card-image card-collage ${itemsClass}">
                        ${covers.map((cover) => `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${this.api.getCoverUrl(cover)}" alt="" loading="lazy">`).join('')}
                    </div>
                `;
            } else if (uniqueCovers.length > 0) {
                imageHTML = `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="${this.api.getCoverUrl(uniqueCovers[0])}" alt="${playlist.name}" class="card-image" loading="lazy">`;
            } else {
                imageHTML = `<img crossorigin="anonymous" referrerpolicy="no-referrer" src="/images/cover_placeholder.svg" alt="${playlist.name}" class="card-image" loading="lazy">`;
            }
        }

        const isCompact = cardSettings.isCompactAlbum();
        const trackCount = playlist.tracks ? playlist.tracks.length : playlist.numberOfTracks || 0;
        const subtitle = customSubtitle || formatCount(trackCount, 'Track');

        return this.createBaseCardHTML({
            type: 'user-playlist',
            id: playlist.id,
            href: `/userplaylist/${playlist.id}`,
            title: escapeHtml(playlist.name),
            subtitle,
            imageHTML: imageHTML,
            isCompact,
            extraAttributes: 'draggable="true"',
            extraClasses: 'user-playlist',
        });
    },

    createAlbumCardHTML(album, { artist: pageArtist = null } = {}) {
        if (contentBlockingSettings?.isHardcodedBlockedAlbum(album)) return '';
        const isBlocked = contentBlockingSettings?.shouldHideAlbum(album);
        let yearDisplay = '';
        if (album.releaseDate) {
            const date = new Date(album.releaseDate);
            if (!isNaN(date.getTime())) yearDisplay = `${date.getFullYear()}`;
        }

        const typeLabel = album.type === 'EP' ? 'EP' : album.type === 'SINGLE' ? 'Single' : '';

        const isCompact = cardSettings.isCompactAlbum();
        let artistName = '';
        if (pageArtist) {
            // The page heading already names this artist, so only other artists are worth a mention
            const { others, isCredited } = getOtherArtists(album, pageArtist);
            const names = others.map((other) => (typeof other === 'string' ? other : other.name)).join(', ');
            artistName = names && isCredited ? `With ${names}` : names;
        } else if (album.artist) {
            artistName = typeof album.artist === 'string' ? album.artist : album.artist.name;
        } else if (album.artists?.length) {
            artistName = album.artists.map((a) => a.name).join(', ');
        }

        return this.createBaseCardHTML({
            type: 'album',
            id: album.id,
            href: album._href || `/album/${album.id}`,
            title: escapeHtml(album.title),
            badge: hasExplicitContent(album) ? this.createExplicitBadge() : '',
            subtitle: [escapeHtml(artistName), yearDisplay, typeLabel].filter(Boolean).join(' • '),
            imageHTML: this.getCoverHTML(
                album.cover,
                escapeHtml(album.title),
                'card-image',
                album._lazy === false ? 'eager' : 'lazy',
                album.videoCoverUrl,
                'album'
            ),
            isCompact,
            extraClasses: isBlocked ? 'blocked' : '',
            extraAttributes: `${
                isBlocked
                    ? `data-tooltip="${contentBlockingSettings.isAlbumBlocked(album.id) ? 'You Blocked This Album' : 'You Blocked This Artist'}"`
                    : ''
            }${coverQueryAttr(album)}`,
        });
    },

    createVideoCardHTML(video, { artist: pageArtist = null } = {}) {
        const cover = [video.imageId, video.image, video.cover].find(
            (candidate) => typeof candidate === 'string' || typeof candidate === 'number'
        );

        return this.createBaseCardHTML({
            type: 'video',
            id: video.id,
            href: `/video/${video.id}`,
            title: escapeHtml(video.title),
            subtitle: [
                pageArtist && isSameArtist(video.artist || video.artists?.[0], pageArtist)
                    ? ''
                    : escapeHtml(getTrackArtists(video)),
                formatTime(video.duration),
            ]
                .filter(Boolean)
                .join(' • '),
            imageHTML: this.getCoverHTML(
                null,
                '',
                'card-image',
                'lazy',
                null,
                'album',
                cover ? this.api.getVideoCoverUrl(cover) : null
            ),
            isCompact: false,
            extraClasses: 'video-card',
            extraAttributes: 'data-type="video" draggable="true"',
        });
    },

    createArtistCardHTML(artist) {
        if (contentBlockingSettings?.isHardcodedBlockedArtist(artist?.id)) return '';
        const isCompact = cardSettings.isCompactArtist();
        const isBlocked = contentBlockingSettings?.shouldHideArtist(artist);

        return this.createBaseCardHTML({
            type: 'artist',
            id: artist.id,
            href: artist._href || `/artist/${artist.id}`,
            title: escapeHtml(artist.name),
            subtitle: '',
            imageHTML: this.getCoverHTML(
                artist.picture,
                escapeHtml(artist.name),
                'card-image',
                artist._lazy === false ? 'eager' : 'lazy',
                null,
                'artist'
            ),
            hasPlay: false,
            isCompact,
            extraClasses: `artist${isBlocked ? ' blocked' : ''}`,
            extraAttributes: isBlocked ? 'data-tooltip="You Blocked This Artist"' : '',
        });
    },

    createTrackCardHTML(track) {
        const isCompact = cardSettings.isCompactAlbum();
        const yearDisplay = getTrackYearDisplay(track);

        return this.createBaseCardHTML({
            type: 'track',
            id: track.id,
            href: `/track/${track.id}`,
            title: escapeHtml(getTrackTitle(track)),
            badge: hasExplicitContent(track) ? this.createExplicitBadge() : '',
            subtitle: `${escapeHtml(getTrackArtists(track))}${yearDisplay}`,
            imageHTML: this.getCoverHTML(
                track.album?.cover,
                escapeHtml(track.title),
                'card-image',
                'lazy',
                track.videoUrl || track.album?.videoCoverUrl
            ),
            isCompact,
            extraAttributes: coverQueryAttr(track).trim(),
        });
    },

    createSkeletonCard(isArtist = false) {
        return `
            <div class="skeleton-card ${isArtist ? 'artist' : ''}">
                <div class="skeleton skeleton-card-image"></div>
                <div class="skeleton skeleton-card-title"></div>
                ${!isArtist ? '<div class="skeleton skeleton-card-subtitle"></div>' : ''}
            </div>
        `;
    },

    createSkeletonCards(count = 6, isArtist = false) {
        return Array(count)
            .fill(0)
            .map(() => this.createSkeletonCard(isArtist))
            .join('');
    },

    // Fills a grid or shelf with cards and links each card to its item. `type` is a card type or a function of the item.
    // `context.artist` is the artist whose page the cards are on.
    renderCards(container, items, type, emptyText = '', context = {}) {
        const creators = {
            album: (item) => this.createAlbumCardHTML(item, context),
            artist: (item) => this.createArtistCardHTML(item),
            folder: (item) => this.createFolderCardHTML(item),
            mix: (item) => this.createMixCardHTML(item),
            playlist: (item) => this.createPlaylistCardHTML(item),
            podcast: (item) => this.createPodcastCardHTML(item),
            track: (item) => this.createTrackCardHTML(item),
            'user-playlist': (item) => this.createUserPlaylistCardHTML(item, item._subtitle),
            video: (item) => this.createVideoCardHTML(item, context),
        };
        // Blocked items render as an empty string, so keep only the ones with markup
        const cards = items
            .map((item) => ({ item, html: creators[typeof type === 'function' ? type(item) : type](item) }))
            .filter(({ html }) => html);

        container.innerHTML = cards.length
            ? cards.map(({ html }) => html).join('')
            : emptyText && createPlaceholder(emptyText);
        cards.forEach(({ item }, index) => trackDataStore.set(container.children[index], item));
    },

    // Adds previous and next buttons to every shelf header, shown only when the shelf overflows
    setupShelfControls(root = document) {
        root.querySelectorAll('[data-shelf-controls]:empty').forEach((controls) => {
            const shelf = root.querySelector(`#${controls.dataset.shelfControls}`);
            if (!shelf) return;
            controls.innerHTML = `
                <button type="button" class="btn-icon" aria-label="Scroll Back" data-tooltip="Scroll Back">${SVG_LEFT_ARROW(20)}</button>
                <button type="button" class="btn-icon" aria-label="Scroll Forward" data-tooltip="Scroll Forward">${SVG_RIGHT_ARROW(20)}</button>
            `;
            const [previous, next] = controls.children;
            const update = () => {
                controls.hidden = shelf.scrollWidth <= shelf.clientWidth + 1;
                previous.disabled = shelf.scrollLeft <= 1;
                next.disabled = shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 1;
            };
            const scroll = (direction) =>
                shelf.scrollBy({ left: direction * Math.round(shelf.clientWidth * 0.8), behavior: 'smooth' });
            previous.addEventListener('click', () => scroll(-1));
            next.addEventListener('click', () => scroll(1));
            shelf.addEventListener('scroll', update, { passive: true });
            new ResizeObserver(update).observe(shelf);
            new MutationObserver(update).observe(shelf, { childList: true });
            update();
        });
    },
};
