export interface MutePlayback {
    isSilent(): boolean;
    isPaused(): boolean;
    pause(): void;
    resume(): void;
}

export class PauseOnMute {
    private pausedByMute = false;
    private wasSilent: boolean;

    constructor(
        private readonly playback: MutePlayback,
        private readonly enabled: () => boolean
    ) {
        this.wasSilent = playback.isSilent();
    }

    sync(): void {
        const silent = this.playback.isSilent();
        if (silent === this.wasSilent) return;
        this.wasSilent = silent;
        if (silent) {
            if (!this.enabled() || this.playback.isPaused()) return;
            this.pausedByMute = true;
            this.playback.pause();
        } else if (this.pausedByMute) {
            this.pausedByMute = false;
            if (this.playback.isPaused()) this.playback.resume();
        }
    }

    onPlay(): void {
        if (!this.playback.isPaused()) this.pausedByMute = false;
    }

    forget(): void {
        this.pausedByMute = false;
    }
}
