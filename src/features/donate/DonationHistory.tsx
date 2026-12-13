import clsx from 'clsx';
import { formatCrypto } from '@/engine/donations/format';
import { donationHeadline, donationLabel } from '@/engine/donations/status';
import type { Donation } from '@/engine/donations/types';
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
                <span className={styles.historyWhen}>{new Date(donation.created).toLocaleString([], WHEN)}</span>
            </span>
            <span className={styles.pill} data-kind={donationHeadline(donation).kind}>
                {donationLabel(donation)}
            </span>
        </button>
    );
}

export function DonationHistory({ onOpen }: { onOpen: () => void }) {
    const history = useDonations((state) => state.history);
    const donations = useDonations((state) => state.donations);
    const viewing = useDonations((state) => state.viewing);
    const open = useDonations((state) => state.open);
    const rows = history.flatMap((id) => donations[id] ?? []);
    if (!rows.length) return null;
    return (
        <section className={donate.card} aria-labelledby="donate-history">
            <h2 className={donate.cardTitle} id="donate-history">
                Your donations
            </h2>
            {rows.map((donation) => (
                <HistoryRow
                    key={donation.id}
                    donation={donation}
                    current={donation.id === viewing}
                    onOpen={() => {
                        onOpen();
                        open(donation.id);
                    }}
                />
            ))}
        </section>
    );
}
