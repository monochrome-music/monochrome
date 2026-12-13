import { useEffect } from 'react';
import { useLocation } from 'wouter';
import type { ReminderMethod } from '@/engine/donations/types';
import { useDonations } from '@/stores/donations';
import { CardPanel } from './CardPanel';
import { CryptoPanel } from './CryptoPanel';
import styles from './Donate.module.css';
import { DonateHero } from './DonateSide';
import { DonationHistory } from './DonationHistory';
import { MethodPicker } from './MethodPicker';
import { OtherWays } from './OtherWays';
import { ReminderModal } from './ReminderModal';
import { ReminderSection } from './ReminderSection';

export default function DonatePage() {
    const [location, navigate] = useLocation();
    const method: ReminderMethod = location === '/donate/card' ? 'card' : 'crypto';

    useEffect(() => {
        const { loadGoal, loadCoins, loadHistory, watch } = useDonations.getState();
        void loadGoal(true);
        void loadCoins();
        void loadHistory();
        return watch();
    }, []);

    const select = (next: ReminderMethod) => navigate(next === 'card' ? '/donate/card' : '/donate', { replace: true });

    return (
        <div className={styles.page}>
            <DonateHero />
            <div className={styles.layout}>
                <div className={styles.main}>
                    <MethodPicker value={method} onChange={select} />
                    <section
                        key={method}
                        className={styles.panel}
                        aria-label={method === 'crypto' ? 'Crypto' : 'Gift card'}
                    >
                        {method === 'crypto' ? <CryptoPanel /> : <CardPanel />}
                    </section>
                </div>
                <aside className={styles.aside}>
                    <DonationHistory onOpen={() => select('crypto')} />
                    <ReminderSection method={method} />
                    <OtherWays />
                </aside>
            </div>
            <ReminderModal />
        </div>
    );
}
