import { AlarmClock } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { getPlayer } from '@/engine/playback/player';
import { formatTime } from '@/lib/format';
import { usePlayer } from '@/stores/player';
import { Button, Field, IconButton, Input, Modal } from '@/ui';
import { startSleepTimer, stopSleepTimer } from './sleep';
import styles from './SleepTimer.module.css';

const PRESETS = [
    { minutes: 15, label: '15 min' },
    { minutes: 30, label: '30 min' },
    { minutes: 45, label: '45 min' },
    { minutes: 60, label: '1 hour' },
    { minutes: 90, label: '1.5 hours' },
    { minutes: 120, label: '2 hours' },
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
            <span>{timer.mode === 'track' ? 'Stopping after this track' : `Stopping in ${formatTime(remaining)}`}</span>
            <div className={styles.statusActions}>
                {timer.mode === 'countdown' && (
                    <Button size="sm" onClick={() => getPlayer().core.sleep.extend(15)}>
                        +15 min
                    </Button>
                )}
                <Button size="sm" variant="danger" onClick={stopSleepTimer}>
                    Turn off
                </Button>
            </div>
        </div>
    );
}

function SleepTimerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const [custom, setCustom] = useState('');
    const inputId = useId();
    const minutes = Number(custom);
    const valid = Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES;

    const start = (value: number | 'track') => {
        startSleepTimer(value);
        setCustom('');
        onClose();
    };
    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (valid) start(minutes);
    };

    return (
        <Modal open={open} onClose={onClose} title="Sleep timer" size="sm">
            <div className={styles.body}>
                <SleepTimerStatus />
                <div className={styles.presets}>
                    {PRESETS.map((preset) => (
                        <Button key={preset.minutes} onClick={() => start(preset.minutes)}>
                            {preset.label}
                        </Button>
                    ))}
                </div>
                <Button fullWidth onClick={() => start('track')}>
                    End of current track
                </Button>
                <form className={styles.custom} onSubmit={submit}>
                    <Field label="Custom (minutes)" htmlFor={inputId} className={styles.customField}>
                        <Input
                            id={inputId}
                            type="number"
                            min={1}
                            max={MAX_MINUTES}
                            value={custom}
                            onChange={(event) => setCustom(event.target.value)}
                            placeholder="1–720"
                        />
                    </Field>
                    <Button type="submit" variant="primary" disabled={!valid}>
                        Start
                    </Button>
                </form>
            </div>
        </Modal>
    );
}

export function SleepTimerButton() {
    const [open, setOpen] = useState(false);
    const active = usePlayer((state) => state.sleepTimer.mode !== 'off');
    return (
        <>
            <IconButton
                label={active ? 'Sleep timer (on)' : 'Sleep timer'}
                icon={<AlarmClock />}
                size="sm"
                round
                active={active}
                onClick={() => setOpen(true)}
            />
            <SleepTimerModal open={open} onClose={() => setOpen(false)} />
        </>
    );
}
