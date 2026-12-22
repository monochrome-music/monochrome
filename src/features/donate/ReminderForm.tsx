import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReminderMethod } from '@/engine/donations/types';
import { errorMessage } from '@/lib/error';
import { useDonationReminder } from '@/stores/donationReminder';
import { Button, Field, Input } from '@/ui';
import styles from './Donate.module.css';

export function ReminderForm({ method }: { method: ReminderMethod }) {
    const { t } = useTranslation();
    const savedContact = useDonationReminder((state) => state.contact);
    const subscribe = useDonationReminder((state) => state.subscribe);
    const [contact, setContact] = useState(savedContact);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const id = useId();

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        const value = contact.trim();
        if (!value) return setError(t('account.donate.reminder.contactRequired'));
        setError(null);
        setBusy(true);
        try {
            setDone(await subscribe(value, method));
        } catch (failure) {
            setError(errorMessage(failure));
        } finally {
            setBusy(false);
        }
    };

    if (done)
        return (
            <p className={styles.reminder} role="status">
                {done}
            </p>
        );
    return (
        <form className={styles.reminder} noValidate onSubmit={(event) => void onSubmit(event)}>
            <Field
                label={t('account.donate.reminder.title')}
                htmlFor={id}
                error={error}
                hint={t('account.donate.reminder.detail')}
            >
                <div className={styles.inline}>
                    <Input
                        id={id}
                        placeholder={t('account.donate.reminder.contact')}
                        maxLength={254}
                        autoComplete="off"
                        value={contact}
                        invalid={Boolean(error)}
                        wrapperClassName={styles.grow}
                        onChange={(event) => setContact(event.target.value)}
                    />
                    <Button type="submit" loading={busy}>
                        {t('account.donate.reminder.set')}
                    </Button>
                </div>
            </Field>
        </form>
    );
}
