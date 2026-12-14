import clsx from 'clsx';
import { useTranslation } from 'react-i18next';
import { formatCrypto } from '@/engine/donations/format';
import { donationHeadline, donationLabel } from '@/engine/donations/status';
import type { Donation } from '@/engine/donations/types';
import { formatDate } from '@/i18n/format';
import { useDonations } from '@/stores/donations';
import { CoinIcon } from './CoinIcon';
import donate from './Donate.module.css';
import styles from './Crypto.module.css';

const WHEN: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };

function HistoryRow({ donation, current, onOpen }: { donation: Donation; current: boolean; onOpen: () => void }) {
    const amount = formatCrypto(donation.actuallyPaid > 0 ? donation.actuallyPaid : donation.payAmount);
    return (
        <button
            type="button"
            className={clsx(styles.historyRow, current && styles.current)}
            aria-current={current || undefined}
            onClick={onOpen}
        >
            <CoinIcon code={donation.coin} />
            <span className={styles.historyText}>
                <span className={styles.historyAmount}>
                    {amount} {donation.coin.toUpperCase()}
                </span>
                <span className={styles.historyWhen}>{formatDate(donation.created, WHEN)}</span>
            </span>
            <span className={styles.pill} data-kind={donationHeadline(donation).kind}>
                {donationLabel(donation)}
            </span>
        </button>
    );
}

export function DonationHistory({ current, onOpen }: { current?: string; onOpen: (id: string) => void }) {
    const { t } = useTranslation();
    const history = useDonations((state) => state.history);
    const donations = useDonations((state) => state.donations);
    const rows = history.flatMap((id) => donations[id] ?? []);
    if (!rows.length) return null;
    return (
        <section className={donate.card} aria-labelledby="donate-history">
            <h2 className={donate.cardTitle} id="donate-history">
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
