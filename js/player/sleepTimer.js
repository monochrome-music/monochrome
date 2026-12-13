import { SVG_CLOCK } from '../icons.js';

/** Sleep timer. */
export const playerSleepTimer = {
    // Sleep Timer Methods
    setSleepTimer(minutes) {
        this.clearSleepTimer();
        if (minutes === 'track') {
            this.sleepAtTrackEnd = true;
            this.sleepTimer = 'track';
            this.updateSleepTimerUI();
            return;
        }
        this.sleepTimerEndTime = Date.now() + minutes * 60 * 1000;
        this.sleepTimer = 'countdown';
        this.sleepTimerInterval = setInterval(() => this._tickSleepTimer(), 250);
        this._tickSleepTimer();
    },

    extendSleepTimer(minutes) {
        if (this.sleepTimer !== 'countdown') return this.setSleepTimer(minutes);
        this.sleepTimerEndTime += minutes * 60 * 1000;
        this._tickSleepTimer();
    },

    _tickSleepTimer() {
        const SLEEP_FADE_MS = 20000;
        const left = this.sleepTimerEndTime - Date.now();
        if (left <= 0) {
            this.activeElement.pause();
            this.clearSleepTimer();
            return;
        }
        const fade = left < SLEEP_FADE_MS ? left / SLEEP_FADE_MS : 1;
        if (fade !== (this._sleepFade ?? 1)) {
            this._sleepFade = fade;
            this.applyReplayGain();
        }
        this.updateSleepTimerUI();
    },

    consumeSleepAtTrackEnd() {
        if (!this.sleepAtTrackEnd) return false;
        this.clearSleepTimer();
        return true;
    },

    clearSleepTimer() {
        if (this.sleepTimerInterval) {
            clearInterval(this.sleepTimerInterval);
            this.sleepTimerInterval = null;
        }
        this.sleepTimer = null;
        this.sleepTimerEndTime = null;
        this.sleepAtTrackEnd = false;
        if (this._sleepFade !== undefined && this._sleepFade !== 1) {
            this._sleepFade = 1;
            this.applyReplayGain();
        }
        this.updateSleepTimerUI();
    },

    getSleepTimerRemaining() {
        if (!this.sleepTimerEndTime) return null;
        const remaining = Math.max(0, this.sleepTimerEndTime - Date.now());
        return Math.ceil(remaining / 1000); // Return seconds remaining
    },

    isSleepTimerActive() {
        return this.sleepTimer !== null;
    },

    updateSleepTimerUI() {
        const remaining = this.getSleepTimerRemaining();
        let label = '';
        let title = 'Sleep Timer';
        if (this.sleepTimer === 'track') {
            label = 'End';
            title = 'Sleep Timer: Stops After This Track';
        } else if (remaining > 0) {
            const h = Math.floor(remaining / 3600);
            const m = Math.floor((remaining % 3600) / 60);
            const sec = remaining % 60;
            label = h ? `${h}:${String(m).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
            title = `Sleep Timer: ${label} Remaining`;
        }
        for (const btn of [document.getElementById('sleep-timer-btn'), document.getElementById('fs-sleep-timer-btn')]) {
            if (!btn) continue;
            btn.dataset.tooltip = title;
            btn.setAttribute('aria-label', title);
            btn.classList.toggle('active', !!label);
            btn.style.color = '';
            if (!label) {
                if (btn.dataset.sleepLabel !== '') btn.innerHTML = SVG_CLOCK(20);
                btn.dataset.sleepLabel = '';
            } else if (btn.dataset.sleepLabel !== label) {
                btn.innerHTML = `<span class="sleep-timer-label">${label}</span>`;
                btn.dataset.sleepLabel = label;
            }
        }
        document.dispatchEvent(new CustomEvent('sleeptimer:tick', { detail: { label, remaining } }));
    },
};
