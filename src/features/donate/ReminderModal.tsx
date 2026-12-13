import { useDonationReminder } from '@/stores/donationReminder';
import { Button, Modal } from '@/ui';
import styles from './Reminder.module.css';
import { ReminderForm } from './ReminderForm';

export function ReminderModal() {
    const prompt = useDonationReminder((state) => state.prompt);
    const close = useDonationReminder((state) => state.closePrompt);
    return (
        <Modal
            open={prompt !== null}
            onClose={close}
            size="sm"
            title="Thank you for donating"
            description="Want a reminder to donate again next month? It's one message a month, and you can unsubscribe at any time."
        >
            {prompt && (
                <ReminderForm
                    initialMethod={prompt}
                    onDone={close}
                    actions={(submit) => (
                        <div className={styles.modalActions}>
                            <Button onClick={close}>Not now</Button>
                            {submit}
                        </div>
                    )}
                />
            )}
        </Modal>
    );
}
