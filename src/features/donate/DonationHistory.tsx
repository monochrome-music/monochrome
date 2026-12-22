import clsx from 'clsx';
import { CreditCard } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
    donationAmount,
    donationHeadline,
    donationLabel,
    isCard,
    isReceived,
    isSettled,
} from '@/engine/donations/status';
import type { Donation } from '@/engine/donations/types';
import { formatDate } from '@/i18n/format';
import { useDonations } from '@/stores/donations';
import { CoinIcon } from './CoinIcon';
import styles from './Donate.module.css';

const WHEN: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };

function HistoryRow({ donation, current, onOpen }: { donation: Donation; current: boolean; onOpen: () => void }) {
    return (
        <button
            type="button"
            className={clsx(styles.historyRow, current && styles.current)}
            aria-current={current || undefined}
            onClick={onOpen}
        >
            {isCard(donation) ? <CreditCard className={styles.historyIcon} /> : <CoinIcon code={donation.coin} />}
            <span className={styles.historyText}>
                <span className={styles.historyAmount}>
                    {donationAmount(donation, donation.actuallyPaid || donation.send || donation.payAmount)}
                </span>
                <span className={styles.historyWhen}>{formatDate(donation.created, WHEN)}</span>
            </span>
            <span className={styles.pill} data-kind={donationHeadline(donation).kind}>
                {donationLabel(donation)}
            </span>
        </button>
    );
}

const isWorthShowing = (donation: Donation) => isReceived(donation) || (!isCard(donation) && !isSettled(donation));

export function DonationHistory({ current, onOpen }: { current?: string; onOpen: (id: string) => void }) {
    const { t } = useTranslation();
    const history = useDonations((state) => state.history);
    const donations = useDonations((state) => state.donations);
    const rows = history.flatMap((id) => donations[id] ?? []).filter(isWorthShowing);
    if (!rows.length) return null;
    return (
        <section className={styles.card} aria-labelledby="donate-history">
            <h2 className={styles.cardTitle} id="donate-history">
                {t('account.donate.history')}
            </h2>
            {rows.map((donation) => (
                <HistoryRow
                    key={donation.id}
                    donation={donation}
                    current={donation.id === current}
                    onOpen={() => onOpen(donation.id)}
                />
            ))}
        </section>
    );
}
