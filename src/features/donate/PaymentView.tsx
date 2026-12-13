import { formatCrypto } from '@/engine/donations/format';
import { donationHeadline } from '@/engine/donations/status';
import type { Donation } from '@/engine/donations/types';
import { useDonations } from '@/stores/donations';
import { Button, ButtonLink } from '@/ui';
import { CopyRow } from './CopyRow';
import { Countdown } from './Countdown';
import styles from './Crypto.module.css';
import { ReminderPrompt } from './ReminderPrompt';

function SendDetails({ donation }: { donation: Donation }) {
    const code = donation.coin.toUpperCase();
    const min = formatCrypto(donation.payAmount);
    return (
        <>
            <p className={styles.note}>
                Send at least{' '}
                <b>
                    {min} {code}
                </b>{' '}
                to this {donation.coinName || code} address{donation.extraId ? ' and include the memo' : ''}. Smaller
                amounts can&apos;t be processed.
            </p>
            <div>
                <CopyRow label="Address" value={donation.payAddress} variant="strong" />
                {donation.extraId && <CopyRow label="Memo / tag (required)" value={donation.extraId} />}
                <CopyRow label={`Minimum (${code})`} value={min} />
            </div>
        </>
    );
}

export function PaymentView({ donation }: { donation: Donation }) {
    const reset = useDonations((state) => state.reset);
    const { kind, title, detail } = donationHeadline(donation);
    const waiting = kind === 'waiting';
    const live = waiting || kind === 'progress';
    const ends = waiting && donation.expires ? new Date(donation.expires).getTime() : 0;
    return (
        <div className={styles.pay}>
            <div className={styles.status} data-kind={kind}>
                <span className={styles.statusDot} />
                <div className={styles.statusText}>
                    <div className={styles.statusTitle}>{title}</div>
                    <div className={styles.statusDetail}>{detail}</div>
                </div>
                {ends > 0 && <Countdown ends={ends} />}
            </div>
            {waiting && <SendDetails donation={donation} />}
            {kind === 'done' && <ReminderPrompt method="crypto" text="Want a reminder to donate again next month?" />}
            <div className={styles.actions}>
                {waiting && donation.walletUri && (
                    <ButtonLink href={donation.walletUri} external>
                        Open in wallet
                    </ButtonLink>
                )}
                <Button variant={live ? 'secondary' : 'primary'} onClick={reset}>
                    {waiting ? 'Cancel' : live ? 'New donation' : 'Donate again'}
                </Button>
            </div>
        </div>
    );
}
