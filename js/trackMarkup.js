/** HTML for track credits, subtitles, quality badges, and empty lists. Every value is escaped here. */
import { deriveTrackQuality, formatQualityBadgeText } from './audioQuality.js';
import { qualityBadgeSettings } from './storage.js';
import { escapeHtml, formatCount } from './text.js';
import { getTrackYearDisplay, getOtherArtists } from './trackMetadata.js';

export const createPlaceholder = (text, isLoading = false) => {
    return `<div class="placeholder-text ${isLoading ? 'loading' : ''}">${escapeHtml(String(text ?? ''))}</div>`;
};

// Nearly every song is FLAC, so lists pass `hasPlainLossless: false` and mark only the exceptions
export const createQualityBadgeHTML = (track, { hasPlainLossless = true } = {}) => {
    if (!track || !qualityBadgeSettings.isEnabled()) return '';

    const playbackInfo = track.playbackQualityInfo || track;
    const derivedQuality = deriveTrackQuality(track);
    const hasDetailedLosslessInfo =
        (playbackInfo.bitDepth || playbackInfo.bit_depth) &&
        (playbackInfo.sampleRateHz ||
            playbackInfo.sample_rate_hz ||
            playbackInfo.sampleRate ||
            playbackInfo.sample_rate);
    if (hasDetailedLosslessInfo) {
        const badgeText = formatQualityBadgeText(playbackInfo, null, derivedQuality);
        if (badgeText) {
            return `<span class="quality-badge quality-hires" data-tooltip="${escapeHtml(badgeText)}">${escapeHtml(badgeText)}</span>`;
        }
    }

    if (
        derivedQuality === 'LOSSLESS' ||
        track?.audioQuality === 'LOSSLESS' ||
        track?.mediaMetadata?.tags?.includes('LOSSLESS') ||
        track?.album?.mediaMetadata?.tags?.includes('LOSSLESS')
    ) {
        return hasPlainLossless ? '<span class="quality-badge quality-hires" data-tooltip="FLAC">FLAC</span>' : '';
    }

    if (derivedQuality === 'HIGH' || derivedQuality === 'LOW') {
        return '<span class="quality-badge quality-hires" data-tooltip="AAC">AAC</span>';
    }

    return '';
};

export const getTrackArtistsHTML = (track = {}, { fallback = 'Unknown Artist' } = {}) => {
    const artists = track?.artists?.length ? track.artists : track?.artist ? [track.artist] : [];
    if (artists.length) {
        return artists
            .map((artist) => {
                if (typeof artist === 'string') return escapeHtml(artist);
                const name = escapeHtml(artist?.name || 'Unknown Artist');
                const sheetId = track.trackerInfo?.sheetId;
                if (sheetId && (track.isTracker || String(track.id).startsWith('tracker-'))) {
                    return `<a class="artist-link" href="/unreleased/${encodeURIComponent(sheetId)}">${name}</a>`;
                }
                if (artist?.id == null) return name;
                return `<a class="artist-link" href="/artist/${encodeURIComponent(artist.id)}">${name}</a>`;
            })
            .join(', ');
    }

    return fallback;
};

/** The line under a track title. It never repeats what the page heading already says. */
export const getTrackSubtitleHTML = (track, { artist: pageArtist = null, showAlbum = false } = {}) => {
    if (track._playCount) return [getTrackArtistsHTML(track), formatCount(track._playCount, 'Play')].join(' • ');
    if (track.isPodcast) {
        const published = new Date(typeof track.dateAdded === 'number' ? track.dateAdded * 1000 : track.dateAdded);
        return track.dateAdded && !isNaN(published.getTime())
            ? published.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
            : '';
    }

    const year = getTrackYearDisplay(track).replace(' • ', '');
    if (!pageArtist) return [getTrackArtistsHTML(track), year].filter(Boolean).join(' • ');

    const { others, isCredited } = getOtherArtists(track, pageArtist);
    const names = others.length ? getTrackArtistsHTML({ ...track, artists: others }) : '';
    const album =
        showAlbum && track.album?.title && track.album.id != null
            ? `<a class="artist-link" href="/album/${encodeURIComponent(track.album.id)}">${escapeHtml(track.album.title)}</a>`
            : '';
    return [album, names && isCredited ? `With ${names}` : names, showAlbum ? year : ''].filter(Boolean).join(' • ');
};
