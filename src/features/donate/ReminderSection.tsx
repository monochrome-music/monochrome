import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReminderMethod } from '@/engine/donations/types';
import { Switch } from '@/ui';
import donate from './Donate.module.css';
import styles from './Reminder.module.css';
import { ReminderForm } from './ReminderForm';

export function ReminderSection({ method }: { method: ReminderMethod }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const titleId = useId();
    const detailId = useId();
    return (
        <section className={donate.card} aria-label={t('account.donate.reminder.title')}>
            <div className={styles.toggle}>
                <span className={styles.toggleText}>
                    <span className={styles.toggleTitle} id={titleId}>
                        {t('account.donate.reminder.title')}
                    </span>
                    <span className={styles.toggleDetail} id={detailId}>
                        {t('account.donate.reminder.detail')}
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
