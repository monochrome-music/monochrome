import type { ReminderMethod } from '@/engine/donations/types';
import { useDonationReminder } from '@/stores/donationReminder';
import { Button } from '@/ui';
import styles from './Reminder.module.css';

export function ReminderPrompt({ method, text }: { method: ReminderMethod; text: string }) {
    const subscribed = useDonationReminder((state) => !!state.contact);
    const openPrompt = useDonationReminder((state) => state.openPrompt);
    if (subscribed) return null;
    return (
        <div className={styles.prompt}>
            <p>{text}</p>
            <Button onClick={() => openPrompt(method)}>Remind me</Button>
        </div>
    );
}
