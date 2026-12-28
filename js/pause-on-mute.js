import { pauseOnMuteSettings } from './storage.js';

export class PauseOnMute {
    constructor(player) {
        this.player = player;
        this.paused = false;
        this.wasSilent = player.userVolume === 0;
        [...player.audioElements, player.video].filter(Boolean).forEach((element) => {
            element.addEventListener('volumechange', () => {
                if (element === player.activeElement) this.sync();
            });
            // Pressing play while muted wins: keep playing, and don't treat the next unmute as a resume.
            element.addEventListener('play', () => {
                if (element !== player.activeElement || element.paused) return;
                this.paused = false;
                this.wasSilent = this.isSilent();
            });
        });
    }

    isSilent() {
        return this.player.activeElement.muted || this.player.userVolume === 0;
    }

    sync() {
        const silent = this.isSilent();
        if (silent === this.wasSilent) return;
        this.wasSilent = silent;
        const el = this.player.activeElement;
        if (silent) {
            if (!pauseOnMuteSettings.isEnabled() || el.paused) return;
            this.paused = true;
            el.pause();
            void this.player.saveQueueState();
        } else if (this.paused) {
            this.paused = false;
            if (el.paused) this.player.safePlay(el).catch((e) => console.error('Resume after unmute failed:', e));
        }
    }

    forget() {
        this.paused = false;
    }
}
