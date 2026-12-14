import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReminderMethod } from '@/engine/donations/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useDonationReminder } from '@/stores/donationReminder';
import { Button, Field, Input, Tabs } from '@/ui';
import { METHODS } from './methods';
import styles from './Reminder.module.css';

interface ReminderFormProps {
    initialMethod: ReminderMethod;
    onDone?: () => void;
    actions?: (submit: ReactNode) => ReactNode;
}

const DONE_CLOSE_MS = 2500;

export function ReminderForm({ initialMethod, onDone, actions = (submit) => submit }: ReminderFormProps) {
    const { t } = useTranslation();
    const savedContact = useDonationReminder((state) => state.contact);
    const subscribe = useDonationReminder((state) => state.subscribe);
    const [method, setMethod] = useState(initialMethod);
    const [contact, setContact] = useState(savedContact);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const input = useRef<HTMLInputElement>(null);
    const contactId = useId();

    useEffect(() => input.current?.focus(), []);

    useEffect(() => {
        if (!done || !onDone) return;
        const timer = setTimeout(onDone, DONE_CLOSE_MS);
        return () => clearTimeout(timer);
    }, [done, onDone]);

    const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setDone(null);
        const value = contact.trim();
        if (!value) return setError(i18n.t('account.donate.reminder.contactRequired'));
        setBusy(true);
        try {
            setDone(await subscribe(value, method));
        } catch (failure) {
            setError(errorMessage(failure));
        } finally {
            setBusy(false);
        }
    };

    const submit = (
        <Button type="submit" variant={onDone ? 'primary' : 'secondary'} loading={busy} fullWidth={!onDone}>
            {busy ? t('account.donate.reminder.setting') : t('account.donate.reminder.set')}
        </Button>
    );

    return (
        <form className={styles.form} noValidate onSubmit={(event) => void onSubmit(event)}>
            <Tabs
                items={METHODS.map((item) => ({ value: item.value, label: t(item.label) }))}
                value={method}
                onChange={setMethod}
                label={t('account.donate.reminder.method')}
                variant="pill"
            />
            <Field label={t('account.donate.reminder.contact')} htmlFor={contactId}>
                <Input
                    ref={input}
                    id={contactId}
                    maxLength={254}
                    autoComplete="off"
                    value={contact}
                    onChange={(event) => setContact(event.target.value)}
                />
            </Field>
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            {done && (
                <p className={styles.ok} role="status">
                    {done}
                </p>
            )}
            {actions(submit)}
        </form>
    );
}
