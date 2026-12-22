import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { changeSubscription, fetchSubscription, sendManageLink } from '@/engine/donations/api';
import { formatMoney } from '@/engine/donations/format';
import type { Subscription } from '@/engine/donations/types';
import { formatDate } from '@/i18n/format';
import { errorMessage } from '@/lib/error';
import { Button, confirm, Field, Input, Skeleton } from '@/ui';
import styles from './Donate.module.css';
import { isEmail } from './draft';
import { Result } from './Result';

const DAY: Intl.DateTimeFormatOptions = { dateStyle: 'long' };

function FindLink({ broken, onDone }: { broken: boolean; onDone: () => void }) {
    const { t } = useTranslation();
    const id = useId();
    const [email, setEmail] = useState('');
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        if (!isEmail(email)) return setError(t('account.donate.email.invalid'));
        setBusy(true);
        setError(null);
        try {
            await sendManageLink(email.trim());
            setSent(true);
        } catch (failure) {
            setError(errorMessage(failure));
        } finally {
            setBusy(false);
        }
    };

    if (sent)
        return (
            <Result
                kind="done"
                title={t('account.donate.manage.sentTitle')}
                detail={t('account.donate.manage.sentDetail', { email: email.trim() })}
            >
                <Button fullWidth onClick={onDone}>
                    {t('account.donate.manage.back')}
                </Button>
            </Result>
        );
    return (
        <form className={styles.form} noValidate onSubmit={(event) => void onSubmit(event)}>
            <div className={styles.resultText}>
                <h2 className={styles.panelTitle}>{t('account.donate.manage.title')}</h2>
                <p className={styles.panelDetail}>
                    {broken ? t('account.donate.manage.broken') : t('account.donate.manage.find')}
                </p>
            </div>
            <Field label={t('account.donate.email.label')} htmlFor={id} error={error}>
                <Input
                    id={id}
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    value={email}
                    invalid={Boolean(error)}
                    onChange={(event) => {
                        setError(null);
                        setEmail(event.target.value);
                    }}
                />
            </Field>
            <div className={styles.actions}>
                <Button type="submit" variant="primary" size="lg" fullWidth loading={busy}>
                    {t('account.donate.manage.send')}
                </Button>
                <Button variant="ghost" fullWidth onClick={onDone}>
                    {t('account.donate.manage.back')}
                </Button>
            </div>
        </form>
    );
}

export function Manage({ sub, token, onDone }: { sub: string; token: string; onDone: () => void }) {
    const { t } = useTranslation();
    const [data, setData] = useState<Subscription | null>(null);
    const [lost, setLost] = useState(!sub || !token);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!sub || !token) return;
        let stale = false;
        fetchSubscription(sub, token).then(
            (next) => !stale && setData(next),
            () => !stale && setLost(true)
        );
        return () => {
            stale = true;
        };
    }, [sub, token]);

    if (lost) return <FindLink broken={Boolean(sub)} onDone={onDone} />;
    if (!data)
        return (
            <div className={styles.form}>
                <Skeleton height="var(--size-lg)" />
                <Skeleton height="10rem" />
            </div>
        );

    const act = async (action: 'cancel' | 'resume') => {
        setBusy(true);
        setError(null);
        try {
            setData(await changeSubscription(sub, token, action));
        } catch (failure) {
            setError(errorMessage(failure));
        } finally {
            setBusy(false);
        }
    };

    const cancel = async () => {
        const sure = await confirm({
            title: t('account.donate.manage.cancelTitle'),
            description: t('account.donate.manage.cancelDetail'),
            confirmLabel: t('account.donate.manage.cancel'),
            cancelLabel: t('account.donate.manage.keep'),
            danger: true,
        });
        if (sure) await act('cancel');
    };

    const money = (value: number) => formatMoney(value, data.currency ?? 'usd');
    const rows = [
        [t('account.donate.amount.label'), t('account.donate.card.monthly', { amount: money(data.usd) })],
        data.since && [t('account.donate.manage.since'), formatDate(data.since, DAY)],
        [t('account.donate.manage.given'), money(data.total)],
        data.next &&
            data.state !== 'ended' && [
                data.state === 'active' ? t('account.donate.manage.next') : t('account.donate.manage.ends'),
                formatDate(data.next, DAY),
            ],
    ].filter((row): row is [string, string] => Array.isArray(row));

    return (
        <div className={styles.form}>
            <div className={styles.resultText}>
                <h2 className={styles.panelTitle}>{t('account.donate.manage.title')}</h2>
                <p className={styles.panelDetail}>{t(`account.donate.manage.state.${data.state}`)}</p>
            </div>
            <dl className={styles.facts}>
                {rows.map(([label, value]) => (
                    <div key={label} className={styles.fact}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            <div className={styles.actions}>
                {data.state === 'canceling' && (
                    <Button variant="primary" size="lg" fullWidth loading={busy} onClick={() => void act('resume')}>
                        {t('account.donate.manage.resume')}
                    </Button>
                )}
                <Button variant={data.state === 'ended' ? 'primary' : 'secondary'} fullWidth onClick={onDone}>
                    {t('account.donate.manage.back')}
                </Button>
                {data.state === 'active' && (
                    <Button variant="ghost" fullWidth loading={busy} onClick={() => void cancel()}>
                        {t('account.donate.manage.cancel')}
                    </Button>
                )}
            </div>
        </div>
    );
}
