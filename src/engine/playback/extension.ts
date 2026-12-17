import { getSetting, setSetting } from '@/engine/storage/settings';
import { SETTINGS } from '@/engine/storage/settings-schema';
import type { Track } from '@/engine/types';
import type { PlayerCore } from './core';
import { fetchArtistPopularTracks, fetchAutoplayTracks, fetchRadioTracks, pickRadioSeeds } from './recommendations';

const RADIO_LOADING_LINGER_MS = 500;

interface ArtistContext {
    artistId: string | null;
    hasMore: boolean;
    fetching: boolean;
}

export class QueueExtension {
    private radioSeeds: Track[] = [];
    private radioFetch: Promise<void> | null = null;
    private autoplayFetch: Promise<void> | null = null;
    private artist: ArtistContext = { artistId: null, hasMore: false, fetching: false };
    private radioLoadingTimer: ReturnType<typeof setTimeout> | undefined;
    radioLoading = false;

    constructor(
        private readonly core: PlayerCore,
        private readonly addTracks: (tracks: Track[]) => Promise<void>
    ) {}

    get radioEnabled(): boolean {
        return getSetting(SETTINGS.radio);
    }

    get autoplayEnabled(): boolean {
        return getSetting(SETTINGS.autoplay);
    }

    get continueEnabled(): boolean {
        return getSetting(SETTINGS.continuePlayback);
    }

    get canExtendArtist(): boolean {
        return this.continueEnabled && !!this.artist.artistId && this.artist.hasMore;
    }

    setRadioSeeds(seeds: Track[]): void {
        this.radioSeeds = seeds;
    }

    async pickSeeds(): Promise<Track[]> {
        this.radioSeeds = await pickRadioSeeds(this.core.track);
        return this.radioSeeds;
    }

    setArtistContext(artistId: string | null): void {
        this.artist = { artistId, hasMore: !!artistId, fetching: false };
    }

    shouldExtendArtist(): boolean {
        const queue = this.core.queue;
        return !this.radioEnabled && this.canExtendArtist && !this.artist.fetching && queue.isLast;
    }

    async fetchArtistTracks(): Promise<Track[]> {
        const state = this.artist;
        if (!state.artistId || state.fetching || !state.hasMore) return [];
        state.fetching = true;
        try {
            const queued = this.core.queue.active.map((e) => e.track);
            return await fetchArtistPopularTracks(state.artistId, queued);
        } catch {
            return [];
        } finally {
            state.fetching = false;
            state.hasMore = false;
        }
    }

    async extendArtistIfNeeded(): Promise<void> {
        if (!this.shouldExtendArtist()) return;
        const tracks = await this.fetchArtistTracks();
        if (tracks.length) await this.addTracks(tracks);
    }

    fetchRadio(): Promise<void> {
        this.radioFetch ??= (async () => {
            this.setRadioLoading(true);
            try {
                if (!this.radioSeeds.length) await this.pickSeeds();
                const seeds = this.radioSeeds.length ? this.radioSeeds : this.core.track ? [this.core.track] : [];
                const queued = this.core.queue.active.map((e) => e.track);
                const tracks = await fetchRadioTracks(seeds, queued, this.core.recent.list());
                if (tracks.length) await this.addTracks(tracks);
            } catch {
                return;
            } finally {
                this.radioFetch = null;
                this.radioLoadingTimer = setTimeout(() => this.setRadioLoading(false), RADIO_LOADING_LINGER_MS);
            }
        })();
        return this.radioFetch;
    }

    private setRadioLoading(loading: boolean): void {
        clearTimeout(this.radioLoadingTimer);
        if (this.radioLoading === loading) return;
        this.radioLoading = loading;
        this.core.notify();
    }

    fetchAutoplay(): Promise<void> {
        this.autoplayFetch ??= (async () => {
            try {
                const queue = this.core.queue;
                const queued = queue.active.map((e) => e.track);
                const tracks = await fetchAutoplayTracks(queued, queue.index, this.core.track, this.core.recent.list());
                if (tracks.length) await this.addTracks(tracks);
            } catch {
                return;
            } finally {
                this.autoplayFetch = null;
            }
        })();
        return this.autoplayFetch;
    }

    disableRadio(): void {
        setSetting(SETTINGS.radio, false);
        this.core.notify();
    }

    enableRadioFlag(): void {
        setSetting(SETTINGS.radio, true);
        this.core.notify();
    }
}
