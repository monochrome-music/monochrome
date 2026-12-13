import { createToggleSetting, readBoolStorage, writeBoolStorage } from './storageAccess.js';
import { isBlockedMetadata } from '../content-filter.ts';

export const radioSettings = {
    ENABLED_KEY: 'radio-enabled',
    ...createToggleSetting('radio-enabled', false),
};

// Autoplay used to be on by default. Turn the saved value off once for everyone who had it.
try {
    const RESET_FLAG = 'autoplay-enabled-reset-v1';
    if (!localStorage.getItem(RESET_FLAG)) {
        localStorage.removeItem('autoplay-enabled');
        localStorage.setItem(RESET_FLAG, '1');
    }
} catch {}

export const autoplaySettings = {
    ENABLED_KEY: 'autoplay-enabled',
    SMART_RECS_KEY: 'smart-recommendations-enabled',

    isEnabled() {
        return readBoolStorage(this.ENABLED_KEY, false);
    },

    setEnabled(enabled) {
        writeBoolStorage(this.ENABLED_KEY, enabled);
    },

    isSmartRecsEnabled() {
        return readBoolStorage(this.SMART_RECS_KEY, true);
    },

    setSmartRecsEnabled(enabled) {
        writeBoolStorage(this.SMART_RECS_KEY, enabled);
    },
};

export const contentBlockingSettings = {
    BLOCKED_ARTISTS_KEY: 'blocked-artists',
    BLOCKED_TRACKS_KEY: 'blocked-tracks',
    BLOCKED_ALBUMS_KEY: 'blocked-albums',

    // Hardcoded always-blocked artist IDs. Merged into the user blocklist on
    // every read so the block survives localStorage clears. To allow playback
    // for one of these artists again, remove the ID from this array.
    HARDCODED_BLOCKED_ARTIST_IDS: [3995478],

    _hardcodedBlockedArtists() {
        return this.HARDCODED_BLOCKED_ARTIST_IDS.map((id) => ({
            id,
            name: null,
            blockedAt: 0,
            hardcoded: true,
        }));
    },

    // Blocked Artists
    getBlockedArtists() {
        try {
            const data = localStorage.getItem(this.BLOCKED_ARTISTS_KEY);
            const user = data ? JSON.parse(data) : [];
            return [...this._hardcodedBlockedArtists(), ...user];
        } catch {
            return this._hardcodedBlockedArtists();
        }
    },

    setBlockedArtists(artists) {
        localStorage.setItem(this.BLOCKED_ARTISTS_KEY, JSON.stringify(artists));
    },

    isArtistBlocked(artistId) {
        if (!artistId) return false;
        return this.getBlockedArtists().some((a) => String(a.id) === String(artistId));
    },

    blockArtist(artist) {
        if (!artist || !artist.id) return;
        const blocked = this.getBlockedArtists();
        if (!blocked.some((a) => String(a.id) === String(artist.id))) {
            blocked.push({
                id: artist.id,
                name: artist.name || 'Unknown Artist',
                blockedAt: Date.now(),
            });
            this.setBlockedArtists(blocked);
        }
    },

    unblockArtist(artistId) {
        const blocked = this.getBlockedArtists().filter((a) => String(a.id) !== String(artistId));
        this.setBlockedArtists(blocked);
    },

    // Blocked Tracks
    getBlockedTracks() {
        try {
            const data = localStorage.getItem(this.BLOCKED_TRACKS_KEY);
            return data ? JSON.parse(data) : [];
        } catch {
            return [];
        }
    },

    setBlockedTracks(tracks) {
        localStorage.setItem(this.BLOCKED_TRACKS_KEY, JSON.stringify(tracks));
    },

    isTrackBlocked(trackId) {
        if (!trackId) return false;
        return this.getBlockedTracks().some((t) => String(t.id) === String(trackId));
    },

    blockTrack(track) {
        if (!track || !track.id) return;
        const blocked = this.getBlockedTracks();
        if (!blocked.some((t) => String(t.id) === String(track.id))) {
            blocked.push({
                id: track.id,
                title: track.title || 'Unknown Track',
                artist: track.artist?.name || track.artist || 'Unknown Artist',
                blockedAt: Date.now(),
            });
            this.setBlockedTracks(blocked);
        }
    },

    unblockTrack(trackId) {
        const blocked = this.getBlockedTracks().filter((t) => String(t.id) !== String(trackId));
        this.setBlockedTracks(blocked);
    },

    // Blocked Albums
    getBlockedAlbums() {
        try {
            const data = localStorage.getItem(this.BLOCKED_ALBUMS_KEY);
            return data ? JSON.parse(data) : [];
        } catch {
            return [];
        }
    },

    setBlockedAlbums(albums) {
        localStorage.setItem(this.BLOCKED_ALBUMS_KEY, JSON.stringify(albums));
    },

    isAlbumBlocked(albumId) {
        if (!albumId) return false;
        return this.getBlockedAlbums().some((a) => String(a.id) === String(albumId));
    },

    blockAlbum(album) {
        if (!album || !album.id) return;
        const blocked = this.getBlockedAlbums();
        if (!blocked.some((a) => String(a.id) === String(album.id))) {
            blocked.push({
                id: album.id,
                title: album.title || 'Unknown Album',
                artist: album.artist?.name || album.artist || 'Unknown Artist',
                blockedAt: Date.now(),
            });
            this.setBlockedAlbums(blocked);
        }
    },

    unblockAlbum(albumId) {
        const blocked = this.getBlockedAlbums().filter((a) => String(a.id) !== String(albumId));
        this.setBlockedAlbums(blocked);
    },

    // Check if track should be hidden (blocked track or by blocked artist)
    shouldHideTrack(track) {
        if (!track) return true;
        if (isBlockedMetadata(track)) return true;
        if (isBlockedMetadata(track.album)) return true;
        if (this.isTrackBlocked(track.id)) return true;
        if (track.artist?.id && this.isArtistBlocked(track.artist.id)) return true;
        if (track.artists?.some((a) => this.isArtistBlocked(a.id))) return true;
        if (track.album?.id && this.isAlbumBlocked(track.album.id)) return true;
        return false;
    },

    // Check if album should be hidden
    shouldHideAlbum(album) {
        if (!album) return true;
        if (isBlockedMetadata(album)) return true;
        if (this.isAlbumBlocked(album.id)) return true;
        if (album.artist?.id && this.isArtistBlocked(album.artist.id)) return true;
        if (album.artists?.some((a) => this.isArtistBlocked(a.id))) return true;
        return false;
    },

    // Check if artist should be hidden
    shouldHideArtist(artist) {
        if (!artist) return true;
        return this.isArtistBlocked(artist.id);
    },

    // True only for hardcoded (non-user-removable) blocks. Renderers use
    // this to omit the item entirely rather than just dim it.
    isHardcodedBlockedArtist(artistId) {
        if (!artistId) return false;
        return this.HARDCODED_BLOCKED_ARTIST_IDS.some((id) => String(id) === String(artistId));
    },

    isHardcodedBlockedTrack(track) {
        if (!track) return false;
        if (isBlockedMetadata(track)) return true;
        if (isBlockedMetadata(track.album)) return true;
        if (track.artist?.id && this.isHardcodedBlockedArtist(track.artist.id)) return true;
        if (track.artists?.some((a) => this.isHardcodedBlockedArtist(a.id))) return true;
        return false;
    },

    isHardcodedBlockedAlbum(album) {
        if (!album) return false;
        if (isBlockedMetadata(album)) return true;
        if (album.artist?.id && this.isHardcodedBlockedArtist(album.artist.id)) return true;
        if (album.artists?.some((a) => this.isHardcodedBlockedArtist(a.id))) return true;
        return false;
    },

    // Filter arrays
    filterTracks(tracks) {
        return tracks.filter((t) => !this.shouldHideTrack(t));
    },

    filterAlbums(albums) {
        return albums.filter((a) => !this.shouldHideAlbum(a));
    },

    filterArtists(artists) {
        return artists.filter((a) => !this.shouldHideArtist(a));
    },

    // Get all blocked items count
    getTotalBlockedCount() {
        return this.getBlockedArtists().length + this.getBlockedTracks().length + this.getBlockedAlbums().length;
    },

    // Clear all blocked items
    clearAllBlocked() {
        localStorage.removeItem(this.BLOCKED_ARTISTS_KEY);
        localStorage.removeItem(this.BLOCKED_TRACKS_KEY);
        localStorage.removeItem(this.BLOCKED_ALBUMS_KEY);
    },
};
