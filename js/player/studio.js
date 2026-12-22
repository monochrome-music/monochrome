import { audioContextManager } from '../audio-context.js';
import { STUDIO_DEFAULTS, studioSettings } from '../storage.js';

const LOOP_CHECK_MS = 40;
const MIN_LOOP_SECONDS = 0.5;
// Stops the loop just short of the end, before the media element reports the track as finished
const END_MARGIN_SECONDS = 0.3;

const getScope = (track) => (track?.isPodcast || String(track?.id).startsWith('podcast_') ? 'podcast' : 'music');

/** Speed, pitch, effects, and the section loop. */
export const playerStudio = {
    getStudioValues() {
        const track = this.currentTrack;
        return (track && studioSettings.getForTrack(track.id)) || studioSettings.get(getScope(track));
    },

    setStudioValues(changes) {
        const values = { ...this.getStudioValues(), ...changes };
        if (this.isStudioRemembered()) studioSettings.rememberTrack(this.currentTrack.id, values);
        else studioSettings.set(getScope(this.currentTrack), values);
        this.applyAudioEffects();
    },

    isStudioRemembered() {
        return Boolean(this.currentTrack && studioSettings.getForTrack(this.currentTrack.id));
    },

    setStudioRemembered(isRemembered) {
        if (!this.currentTrack) return;
        const { id } = this.currentTrack;
        const scope = getScope(this.currentTrack);
        const values = this.getStudioValues();
        // What was changed during this track belongs to it alone, so other tracks get their earlier values back.
        // Forgetting keeps the current sound, now for every track.
        if (isRemembered) {
            studioSettings.rememberTrack(id, values);
            studioSettings.set(scope, this._studioBaseline ?? values);
        } else {
            studioSettings.forgetTrack(id);
            studioSettings.set(scope, values);
        }
        this.applyAudioEffects();
    },

    hasStudioEffects() {
        const values = this.getStudioValues();
        return Object.keys(STUDIO_DEFAULTS).some(
            // Both switches only matter next to a changed speed or pitch
            (key) => !['keepPitch', 'naturalVoice'].includes(key) && values[key] !== STUDIO_DEFAULTS[key]
        );
    },

    /** Crossfades play the next track outside the audio graph, so they wait until the sound is unprocessed. */
    hasStudioStages() {
        return audioContextManager.hasStudioStages();
    },

    applyAudioEffects() {
        const values = this.getStudioValues();
        const element = this.activeElement;
        if (this._studioTrackId !== this.currentTrack?.id) {
            this._studioTrackId = this.currentTrack?.id;
            this._studioBaseline = studioSettings.get(getScope(this.currentTrack));
        }
        if (element.playbackRate !== values.speed) element.playbackRate = values.speed;
        if (element.preservesPitch !== values.keepPitch) element.preservesPitch = values.keepPitch;
        audioContextManager.setStudioValues(values);

        // The media element reports every "canplay", so only real changes are announced
        const state = JSON.stringify([this.currentTrack?.id, this.isStudioRemembered(), values]);
        if (state === this._studioState) return;
        this._studioState = state;
        if (this.sectionLoop && this.sectionLoop.trackId !== this.currentTrack?.id) this.clearSectionLoop();
        window.dispatchEvent(new CustomEvent('studio-changed'));
        this.updateMediaSessionPositionState();
    },

    getSectionLoop() {
        return this.sectionLoop?.trackId === this.currentTrack?.id ? (this.sectionLoop ?? null) : null;
    },

    /** Marks the current position as the "start" or "end" of the loop. */
    markSectionLoop(edge) {
        const element = this.activeElement;
        if (!this.currentTrack || !Number.isFinite(element.duration)) return;
        const last = element.duration - END_MARGIN_SECONDS;
        const time = Math.min(element.currentTime, last);
        const loop = { trackId: this.currentTrack.id, start: null, end: null, ...this.getSectionLoop(), [edge]: time };

        // Marks can be set in any order, and a new mark on the wrong side of the other one replaces it
        if (loop.start !== null && loop.end !== null && loop.end - loop.start < MIN_LOOP_SECONDS) {
            loop[edge === 'start' ? 'end' : 'start'] = null;
        }
        this.sectionLoop = loop;
        this.watchSectionLoop();
        window.dispatchEvent(new CustomEvent('studio-changed'));
    },

    /** One key walks through the loop: mark the start, mark the end, then turn it off. */
    cycleSectionLoop() {
        const loop = this.getSectionLoop();
        if (!loop || loop.start === null) this.markSectionLoop('start');
        else if (loop.end === null) this.markSectionLoop('end');
        else this.clearSectionLoop();
        return this.getSectionLoop();
    },

    clearSectionLoop() {
        clearInterval(this._sectionLoopTimer);
        this.sectionLoop = null;
        window.dispatchEvent(new CustomEvent('studio-changed'));
    },

    isLoopingSection() {
        const loop = this.getSectionLoop();
        return Boolean(loop && loop.start !== null && loop.end !== null);
    },

    // "timeupdate" fires about four times a second, which is too coarse for a tight loop
    watchSectionLoop() {
        clearInterval(this._sectionLoopTimer);
        if (!this.isLoopingSection()) return;
        this._sectionLoopTimer = setInterval(() => {
            if (!this.isLoopingSection()) {
                clearInterval(this._sectionLoopTimer);
                return;
            }
            const element = this.activeElement;
            const { start, end } = this.sectionLoop;
            if (!element.paused && !element.seeking && element.currentTime >= end) void this.seekTo(start);
        }, LOOP_CHECK_MS);
    },
};
