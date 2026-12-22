import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { donationHeadline, isCard, isMonthly, isReceived, isSettled } from '@/engine/donations/status';
import { useDonations } from '@/stores/donations';
import { Button, Skeleton } from '@/ui';
import { CardPay } from './CardPay';
import { CryptoPay } from './CryptoPay';
import styles from './Donate.module.css';
import { ReminderForm } from './ReminderForm';
import { Result } from './Result';

export function DonationView({ id, onReset }: { id: string; onReset: () => void }) {
    const { t } = useTranslation();
    const donation = useDonations((state) => state.donations[id]);
    const follow = useDonations((state) => state.follow);
    const [paid, setPaid] = useState(false);

    useEffect(() => follow(id, onReset), [follow, id, onReset, paid]);

    if (!donation)
        return (
            <div className={styles.form}>
                <Skeleton height="var(--size-lg)" />
                <Skeleton height="14rem" />
            </div>
        );

    const headline = donationHeadline(donation);
    if (isReceived(donation)) {
        const monthly = isMonthly(donation);
        return (
            <Result
                kind="done"
                title={headline.title}
                detail={monthly ? t('account.donate.done.monthly') : headline.detail}
            >
                {!monthly && <ReminderForm method={isCard(donation) ? 'card' : 'crypto'} />}
                <Button fullWidth onClick={onReset}>
                    {t('account.donate.done.again')}
                </Button>
            </Result>
        );
    }
    if (isSettled(donation))
        return (
            <Result kind="dead" title={headline.title} detail={headline.detail}>
                <Button variant="primary" fullWidth onClick={onReset}>
                    {t('account.donate.done.startOver')}
                </Button>
            </Result>
        );
    if (!isCard(donation)) return <CryptoPay donation={donation} onChange={onReset} />;
    if (paid)
        return (
            <Result
                kind="busy"
                title={t('account.donate.card.confirming')}
                detail={t('account.donate.card.fewSeconds')}
            />
        );
    const { clientSecret, publishableKey } = donation;
    if (clientSecret && publishableKey)
        return (
            <CardPay
                donation={donation}
                clientSecret={clientSecret}
                publishableKey={publishableKey}
                onPaid={() => setPaid(true)}
                onChange={onReset}
            />
        );
    return (
        <Result kind="busy" title={headline.title} detail={headline.detail}>
            <Button fullWidth onClick={onReset}>
                {t('account.donate.done.startOver')}
            </Button>
        </Result>
    );
}
