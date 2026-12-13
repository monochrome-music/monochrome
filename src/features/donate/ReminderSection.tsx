import { useId, useState } from 'react';
import type { ReminderMethod } from '@/engine/donations/types';
import { Switch } from '@/ui';
import styles from './Reminder.module.css';
import { ReminderForm } from './ReminderForm';

export function ReminderSection({ method }: { method: ReminderMethod }) {
    const [open, setOpen] = useState(false);
    const titleId = useId();
    const detailId = useId();
    return (
        <section className={styles.section} aria-label="Monthly reminder">
            <div className={styles.toggle}>
                <span className={styles.toggleText}>
                    <span className={styles.toggleTitle} id={titleId}>
                        Receive monthly reminders
                    </span>
                    <span className={styles.toggleDetail} id={detailId}>
                        May we remind you once a month to donate?
                    </span>
                </span>
                <Switch
                    checked={open}
                    onCheckedChange={setOpen}
                    aria-labelledby={titleId}
                    aria-describedby={detailId}
                />
            </div>
            {open && <ReminderForm initialMethod={method} />}
        </section>
    );
}
