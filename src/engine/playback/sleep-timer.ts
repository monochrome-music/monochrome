const FADE_MS = 20_000;
const TICK_MS = 250;

type SleepTimerMode = 'off' | 'track' | 'countdown';

export interface SleepTimerState {
    mode: SleepTimerMode;
    endsAt: number | null;
}

interface SleepTimerHooks {
    onFade(fade: number): void;
    onExpire(): void;
    onChange(state: SleepTimerState): void;
}

export class SleepTimer {
    private mode: SleepTimerMode = 'off';
    private endsAt: number | null = null;
    private interval: ReturnType<typeof setInterval> | null = null;
    private fade = 1;

    constructor(private readonly hooks: SleepTimerHooks) {}

    get state(): SleepTimerState {
        return { mode: this.mode, endsAt: this.endsAt };
    }

    get fadeLevel(): number {
        return this.fade;
    }

    set(minutes: number | 'track'): void {
        this.clear();
        if (minutes === 'track') {
            this.mode = 'track';
            this.hooks.onChange(this.state);
            return;
        }
        this.mode = 'countdown';
        this.endsAt = Date.now() + minutes * 60_000;
        this.interval = setInterval(() => this.tick(), TICK_MS);
        this.tick();
    }

    extend(minutes: number): void {
        if (this.mode !== 'countdown' || this.endsAt === null) return this.set(minutes);
        this.endsAt += minutes * 60_000;
        this.tick();
    }

    consumeTrackEnd(): boolean {
        if (this.mode !== 'track') return false;
        this.clear();
        return true;
    }

    remainingSeconds(): number | null {
        return this.endsAt === null ? null : Math.ceil(Math.max(0, this.endsAt - Date.now()) / 1000);
    }

    clear(): void {
        if (this.interval) clearInterval(this.interval);
        this.interval = null;
        this.mode = 'off';
        this.endsAt = null;
        if (this.fade !== 1) {
            this.fade = 1;
            this.hooks.onFade(1);
        }
        this.hooks.onChange(this.state);
    }

    private tick(): void {
        const left = (this.endsAt ?? 0) - Date.now();
        if (left <= 0) {
            this.hooks.onExpire();
            this.clear();
            return;
        }
        const fade = left < FADE_MS ? left / FADE_MS : 1;
        if (fade !== this.fade) {
            this.fade = fade;
            this.hooks.onFade(fade);
        }
    }
}
