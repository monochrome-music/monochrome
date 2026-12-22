import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { coinNetwork, coinTicker, formatCountdown, formatCrypto, paymentUri } from '@/engine/donations/format';
import { donationHeadline } from '@/engine/donations/status';
import type { Donation } from '@/engine/donations/types';
import { copyText } from '@/lib/url';
import { Button, toast } from '@/ui';
import { CoinIcon } from './CoinIcon';
import styles from './Donate.module.css';
import { QrCode } from './QrCode';

const COPIED_MS = 1500;

function CopyRow({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), COPIED_MS);
        return () => clearTimeout(timer);
    }, [copied]);

    const copy = async () => {
        if (await copyText(value)) setCopied(true);
        else toast.error(t('account.donate.copyFailed'));
    };

    return (
        <button
            type="button"
            className={styles.copyRow}
            aria-label={t('account.donate.pay.copy', { label })}
            onClick={() => void copy()}
        >
            <span className={styles.copyText}>
                <span className={styles.copyLabel}>{label}</span>
                <span className={styles.copyValue}>{suffix ? `${value} ${suffix}` : value}</span>
            </span>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        </button>
    );
}

function Countdown({ expires }: { expires: string }) {
    const { t } = useTranslation();
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    const left = (Date.parse(expires) - now) / 1000;
    return left > 0 ? <>{t('account.donate.pay.expires', { time: formatCountdown(left) })}</> : null;
}

export function CryptoPay({ donation, onChange }: { donation: Donation; onChange: () => void }) {
    const { t } = useTranslation();
    const { coin, payAddress, extraId, payAmount } = donation;
    const ticker = coinTicker(coin);
    const amount = Math.max(donation.send ?? 0, payAmount);
    const uri = paymentUri(payAddress, donation.walletUri, amount, payAmount);
    const network = coinNetwork(coin) ?? donation.coinName ?? ticker;
    const memo = coin === 'xrp' ? t('account.donate.pay.tag') : t('account.donate.pay.memo');
    const headline = donationHeadline(donation);
    return (
        <div className={styles.form}>
            <div className={styles.summary}>
                <CoinIcon code={coin} />
                <span className={styles.summaryText}>{`${formatCrypto(amount)} ${ticker}`}</span>
                <Button size="sm" variant="ghost" onClick={onChange}>
                    {t('account.donate.pay.change')}
                </Button>
            </div>
            <QrCode value={uri} label={t('account.donate.pay.qr')} />
            <div className={styles.copyRows}>
                <CopyRow label={t('account.donate.amount.label')} value={formatCrypto(amount)} suffix={ticker} />
                <CopyRow label={t('account.donate.pay.address')} value={payAddress} />
                {extraId && <CopyRow label={memo} value={extraId} />}
            </div>
            <p className={styles.hint}>
                <Trans i18nKey="account.donate.pay.only" values={{ coin: ticker, network }} components={{ b: <b /> }} />
                {extraId && ` ${t('account.donate.pay.memoNeeded', { memo })}`}
            </p>
            {uri !== payAddress && (
                <a className={styles.wallet} href={uri}>
                    {t('account.donate.pay.wallet')}
                </a>
            )}
            <div className={styles.waiting} role="status">
                <span className={styles.dot} data-kind={headline.kind} />
                <span className={styles.waitingText}>
                    <span>{headline.title}</span>
                    <span className={styles.hint}>
                        {headline.kind === 'waiting' && donation.expires ? (
                            <Countdown expires={donation.expires} />
                        ) : (
                            headline.detail
                        )}
                    </span>
                </span>
            </div>
        </div>
    );
}
