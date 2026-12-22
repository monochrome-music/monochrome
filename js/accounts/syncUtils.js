// js/accounts/syncUtils.js
import { toSeconds } from '../duration.js';

/**
 * Minifies a music entity (track, video, album, artist, playlist, mix) for local DB or cloud sync storage.
 *
 * @param {string} type
 * @param {Record<string, any>} item
 * @param {{
 *   defaultAddedAtNow?: boolean,
 *   includeLocalTrackFields?: boolean,
 *   includeMediaMetadata?: boolean,
 *   playlistCreatedAtFallback?: boolean,
 *   includeMixDescription?: boolean
 * }} [options]
 * @returns {Record<string, any>}
 */
export function minifyLibraryItem(type, item, options = {}) {
    if (!item) return item;

    const {
        defaultAddedAtNow = false,
        includeLocalTrackFields = false,
        includeMediaMetadata = false,
        playlistCreatedAtFallback = false,
        includeMixDescription = false,
    } = options;

    const normalizedType = String(type || '').toLowerCase();
    const fallbackAddedAt = defaultAddedAtNow ? Date.now() : null;
    const base = {
        id: item.id,
        addedAt: item.addedAt || fallbackAddedAt,
    };

    if (normalizedType === 'track') {
        const album = item.album
            ? {
                  id: item.album.id,
                  title: item.album.title || null,
                  cover: item.album.cover || null,
                  releaseDate: item.album.releaseDate || null,
                  vibrantColor: item.album.vibrantColor || null,
                  artist: item.album.artist || null,
                  numberOfTracks: item.album.numberOfTracks || null,
                  ...(includeMediaMetadata
                      ? { mediaMetadata: item.album.mediaMetadata ? { tags: item.album.mediaMetadata.tags } : null }
                      : {}),
              }
            : null;

        const baseTrack = {
            ...base,
            title: item.title || null,
            duration: toSeconds(item.duration) || null,
            explicit: item.explicit || false,
            artist: item.artist || (item.artists && item.artists.length > 0 ? item.artists[0] : null) || null,
            artists: item.artists?.map((a) => ({ id: a.id, name: a.name || null })) || [],
            album,
            copyright: item.copyright || null,
            isrc: item.isrc || null,
            trackNumber: item.trackNumber || null,
            streamStartDate: item.streamStartDate || null,
            version: item.version || null,
            mixes: item.mixes || null,
            bpm: item.bpm || null,
            key: item.key || null,
            keyScale: item.keyScale || null,
            isPodcast: item.isPodcast || (item.id && String(item.id).startsWith('podcast_')) || null,
            enclosureUrl: item.enclosureUrl || null,
            enclosureType: item.enclosureType || null,
            enclosureLength: item.enclosureLength || null,
        };

        if (!includeLocalTrackFields) {
            return baseTrack;
        }

        return {
            ...baseTrack,
            isTracker: item.isTracker || (item.id && String(item.id).startsWith('tracker-')),
            trackerInfo: item.trackerInfo || null,
            audioUrl: item.remoteUrl || item.audioUrl || null,
            remoteUrl: item.remoteUrl || null,
            audioQuality: item.audioQuality || null,
            mediaMetadata: item.mediaMetadata ? { tags: item.mediaMetadata.tags } : null,
        };
    }

    if (normalizedType === 'video') {
        return {
            ...base,
            type: 'video',
            title: item.title || null,
            duration: toSeconds(item.duration) || null,
            image: item.image || item.cover || null,
            artist: item.artist || (item.artists && item.artists.length > 0 ? item.artists[0] : null) || null,
            artists: item.artists?.map((a) => ({ id: a.id, name: a.name || null })) || [],
            album: item.album || { title: 'Video', cover: item.image || item.cover },
        };
    }

    if (normalizedType === 'album') {
        return {
            ...base,
            title: item.title || null,
            cover: item.cover || null,
            releaseDate: item.releaseDate || null,
            explicit: item.explicit || false,
            artist: item.artist
                ? { name: item.artist.name || null, id: item.artist.id }
                : item.artists?.[0]
                  ? { name: item.artists[0].name || null, id: item.artists[0].id }
                  : null,
            type: item.type || null,
            numberOfTracks: item.numberOfTracks || null,
        };
    }

    if (normalizedType === 'artist') {
        return {
            ...base,
            name: item.name || null,
            picture: item.picture || item.image || null,
        };
    }

    if (normalizedType === 'playlist') {
        return {
            uuid: item.uuid || item.id,
            addedAt: item.addedAt || (playlistCreatedAtFallback ? item.createdAt || null : fallbackAddedAt),
            title: item.title || item.name || null,
            image: item.image || item.squareImage || item.cover || null,
            numberOfTracks: item.numberOfTracks || (item.tracks ? item.tracks.length : 0),
            user: item.user ? { name: item.user.name || null } : null,
        };
    }

    if (normalizedType === 'mix') {
        const result = {
            id: item.id,
            addedAt: item.addedAt ?? fallbackAddedAt,
            title: item.title,
            subTitle: item.subTitle,
            mixType: item.mixType,
            cover: item.cover,
        };
        if (includeMixDescription) {
            result.description = item.description;
        }
        return result;
    }

    return item;
}
