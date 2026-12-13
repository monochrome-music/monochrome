import { Popover } from '@base-ui/react/popover';
import { AlarmClock } from 'lucide-react';
import { use, useEffect, useState, type FormEvent } from 'react';
import { getPlayer } from '@/engine/playback/player';
import { formatTime } from '@/lib/format';
import { usePlayer } from '@/stores/player';
import { IconButton } from '@/ui';
import { PortalContext } from '@/ui/overlay/portalContext';
import { startSleepTimer, stopSleepTimer } from './sleep';
import styles from './SleepTimer.module.css';

const PRESETS = [
    { minutes: 15, label: '15m' },
    { minutes: 30, label: '30m' },
    { minutes: 45, label: '45m' },
    { minutes: 60, label: '1h' },
    { minutes: 90, label: '1.5h' },
    { minutes: 120, label: '2h' },
];
const MAX_MINUTES = 720;

const useNow = (active: boolean) => {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!active) return;
        const id = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [active]);
    return now;
};

function SleepTimerStatus() {
    const timer = usePlayer((state) => state.sleepTimer);
    const now = useNow(timer.mode === 'countdown');
    if (timer.mode === 'off') return null;
    const remaining = timer.endsAt ? Math.max(0, (timer.endsAt - now) / 1000) : 0;
    return (
        <div className={styles.status}>
            <span className={styles.remaining}>{timer.mode === 'track' ? 'End of track' : formatTime(remaining)}</span>
            {timer.mode === 'countdown' && (
                <button type="button" className={styles.chip} onClick={() => getPlayer().core.sleep.extend(15)}>
                    +15m
                </button>
            )}
            <button type="button" className={styles.chip} data-danger onClick={stopSleepTimer}>
                Off
            </button>
        </div>
    );
}

function SleepTimerPanel({ onDone }: { onDone: () => void }) {
    const [custom, setCustom] = useState('');
    const minutes = Number(custom);
    const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES;

    const start = (value: number | 'track') => {
        startSleepTimer(value);
        setCustom('');
        onDone();
    };
    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (valid) start(minutes);
    };

    return (
        <div className={styles.panel}>
            <div className={styles.header}>
                <span className={styles.title}>Sleep timer</span>
            </div>
            <SleepTimerStatus />
            <div className={styles.presets}>
                {PRESETS.map((preset) => (
                    <button
                        key={preset.minutes}
                        type="button"
                        className={styles.chip}
                        onClick={() => start(preset.minutes)}
                    >
                        {preset.label}
                    </button>
                ))}
            </div>
            <button type="button" className={styles.chip} onClick={() => start('track')}>
                End of track
            </button>
            <form className={styles.custom} onSubmit={submit}>
                <input
                    aria-label="Custom minutes"
                    className={styles.input}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_MINUTES}
                    value={custom}
                    onChange={(event) => setCustom(event.target.value)}
                    placeholder="Custom min"
                />
                <button type="submit" className={styles.chip} data-primary disabled={!valid}>
                    Start
                </button>
            </form>
        </div>
    );
}

export function SleepTimerButton() {
    const [open, setOpen] = useState(false);
    const root = use(PortalContext);
    const active = usePlayer((state) => state.sleepTimer.mode !== 'off');
    return (
        <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger
                render={
                    <IconButton
                        label={active ? 'Sleep timer (on)' : 'Sleep timer'}
                        icon={<AlarmClock />}
                        size="sm"
                        round
                        active={active || open}
                    />
                }
            />
            <Popover.Portal container={root ?? undefined}>
                <Popover.Positioner side="top" align="end" sideOffset={10} className={styles.positioner}>
                    <Popover.Popup className={styles.popup} initialFocus={(type) => type === 'keyboard'}>
                        <SleepTimerPanel onDone={() => setOpen(false)} />
                    </Popover.Popup>
                </Popover.Positioner>
            </Popover.Portal>
        </Popover.Root>
    );
}
