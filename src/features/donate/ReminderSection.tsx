import { useId, useState } from 'react';
import type { ReminderMethod } from '@/engine/donations/types';
import { Switch } from '@/ui';
import donate from './Donate.module.css';
import styles from './Reminder.module.css';
import { ReminderForm } from './ReminderForm';

export function ReminderSection({ method }: { method: ReminderMethod }) {
    const [open, setOpen] = useState(false);
    const titleId = useId();
    const detailId = useId();
    return (
        <section className={donate.card} aria-label="Monthly reminder">
            <div className={styles.toggle}>
                <span className={styles.toggleText}>
                    <span className={styles.toggleTitle} id={titleId}>
                        Monthly reminder
                    </span>
                    <span className={styles.toggleDetail} id={detailId}>
                        One message a month, unsubscribe any time.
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
