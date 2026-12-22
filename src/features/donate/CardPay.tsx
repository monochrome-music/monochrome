import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { donationAmount, isMonthly } from '@/engine/donations/status';
import { openCardForm, type CardForm } from '@/engine/donations/stripe';
import type { Donation } from '@/engine/donations/types';
import { Button, Skeleton } from '@/ui';
import styles from './Donate.module.css';

interface CardPayProps {
    donation: Donation;
    clientSecret: string;
    publishableKey: string;
    onPaid: () => void;
    onChange: () => void;
}

export function CardPay({ donation, clientSecret, publishableKey, onPaid, onChange }: CardPayProps) {
    const { t, i18n } = useTranslation();
    const host = useRef<HTMLDivElement>(null);
    const form = useRef<CardForm | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [phase, setPhase] = useState<'loading' | 'ready' | 'broken'>('loading');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const monthly = isMonthly(donation);
    const amount = donationAmount(donation, donation.payAmount);
    const { language } = i18n;

    useEffect(() => {
        const parent = host.current;
        if (!parent) return;
        let closed = false;
        const target = document.createElement('div');
        parent.append(target);
        const fail = () => !closed && setPhase('broken');
        openCardForm({
            host: target,
            publishableKey,
            clientSecret,
            language,
            onReady: () => !closed && setPhase('ready'),
            onError: fail,
        }).then((opened) => {
            if (closed) opened.close();
            else form.current = opened;
        }, fail);
        return () => {
            closed = true;
            form.current?.close();
            form.current = null;
            target.remove();
        };
    }, [publishableKey, clientSecret, language, attempt]);

    const onSubmit = async (event: FormEvent) => {
        event.preventDefault();
        if (!form.current || busy) return;
        setBusy(true);
        setError(null);
        try {
            const problem = await form.current.confirm();
            if (problem === null) return onPaid();
            setError(problem || t('account.donate.card.failed'));
        } catch {
            setError(t('account.donate.card.failed'));
        }
        setBusy(false);
    };

    return (
        <form className={styles.form} noValidate onSubmit={(event) => void onSubmit(event)}>
            <div className={styles.summary}>
                <span className={styles.summaryText}>
                    {monthly ? t('account.donate.card.monthly', { amount }) : t('account.donate.card.once', { amount })}
                </span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={onChange}>
                    {t('account.donate.pay.change')}
                </Button>
            </div>
            {phase === 'broken' ? (
                <div className={styles.notice} role="alert">
                    <p>{t('account.donate.card.loadFailed')}</p>
                    <Button
                        size="sm"
                        onClick={() => {
                            setPhase('loading');
                            setAttempt((count) => count + 1);
                        }}
                    >
                        {t('account.donate.retry')}
                    </Button>
                </div>
            ) : (
                <div className={styles.cardForm} data-phase={phase}>
                    {phase === 'loading' && (
                        <div className={styles.cardLoading}>
                            <Skeleton height="var(--size-lg)" />
                            <Skeleton height="var(--size-lg)" />
                            <Skeleton height="var(--size-lg)" />
                        </div>
                    )}
                    <div ref={host} className={styles.cardHost} />
                </div>
            )}
            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth loading={busy} disabled={phase !== 'ready'}>
                {monthly ? t('account.donate.card.payMonthly', { amount }) : t('account.donate.card.pay', { amount })}
            </Button>
            <p className={styles.fine}>
                {monthly && `${t('account.donate.card.agree', { amount })} `}
                {t('account.donate.card.secure')}
            </p>
        </form>
    );
}
